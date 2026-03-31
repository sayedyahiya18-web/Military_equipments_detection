from flask import Flask, render_template, request, redirect, url_for, session, jsonify, send_from_directory
from flask_sqlalchemy import SQLAlchemy
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
import os, json, threading
from datetime import datetime
from detector import process_video

app = Flask(__name__)
app.secret_key = 'sentinel_military_secret_2025'
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///military.db'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False
app.config['UPLOAD_FOLDER'] = os.path.join(os.path.dirname(__file__), 'uploads')
app.config['PROCESSED_FOLDER'] = os.path.join(os.path.dirname(__file__), 'processed')
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB

db = SQLAlchemy(app)

# ─── Models ─────────────────────────────────────────────────────────────────

class User(db.Model):
    id          = db.Column(db.Integer, primary_key=True)
    military_id = db.Column(db.String(50), unique=True, nullable=False)
    post        = db.Column(db.String(100), nullable=False)
    password    = db.Column(db.String(200), nullable=False)
    is_active   = db.Column(db.Boolean, default=False)
    last_login  = db.Column(db.DateTime, nullable=True)
    analyses    = db.relationship('Analysis', backref='user', lazy=True)

class Analysis(db.Model):
    id            = db.Column(db.Integer, primary_key=True)
    user_id       = db.Column(db.Integer, db.ForeignKey('user.id'), nullable=False)
    filename      = db.Column(db.String(200), nullable=False)
    status        = db.Column(db.String(50), default='queued')   # queued|processing|done|error
    analysis_type = db.Column(db.String(20), default='video')    # video|image
    results       = db.Column(db.Text, nullable=True)            # JSON
    total_frames  = db.Column(db.Integer, default=0)
    frames_done   = db.Column(db.Integer, default=0)
    created_at    = db.Column(db.DateTime, default=datetime.utcnow)
    completed_at  = db.Column(db.DateTime, nullable=True)

with app.app_context():
    db.create_all()

# ─── Helpers ─────────────────────────────────────────────────────────────────

ALLOWED_VIDEO = {'mp4', 'avi', 'mov', 'mkv', 'wmv'}
ALLOWED_IMAGE = {'jpg', 'jpeg', 'png', 'bmp', 'webp'}

def allowed_video(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_VIDEO

def allowed_image(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_IMAGE

def login_required(f):
    from functools import wraps
    @wraps(f)
    def decorated(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('login'))
        return f(*args, **kwargs)
    return decorated

# ─── Auth Routes ─────────────────────────────────────────────────────────────

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        mid  = request.form.get('military_id', '').strip()
        pwd  = request.form.get('password', '').strip()
        user = User.query.filter_by(military_id=mid).first()
        if user and check_password_hash(user.password, pwd):
            session['user_id']     = user.id
            session['military_id'] = user.military_id
            session['post']        = user.post
            user.is_active  = True
            user.last_login = datetime.utcnow()
            db.session.commit()
            return redirect(url_for('dashboard'))
        return render_template('login.html', error='Invalid Military ID or password.')
    return render_template('login.html')

@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        mid  = request.form.get('military_id', '').strip()
        post = request.form.get('post', '').strip()
        pwd  = request.form.get('password', '').strip()
        cpwd = request.form.get('confirm_password', '').strip()
        if not mid or not post or not pwd:
            return render_template('signup.html', error='All fields are required.')
        if pwd != cpwd:
            return render_template('signup.html', error='Passwords do not match.')
        if User.query.filter_by(military_id=mid).first():
            return render_template('signup.html', error='Military ID already registered.')
        user = User(military_id=mid, post=post, password=generate_password_hash(pwd))
        db.session.add(user)
        db.session.commit()
        return redirect(url_for('login'))
    return render_template('signup.html')

@app.route('/logout')
def logout():
    uid = session.get('user_id')
    if uid:
        user = User.query.get(uid)
        if user:
            user.is_active = False
            db.session.commit()
    session.clear()
    return redirect(url_for('index'))

# ─── Dashboard ───────────────────────────────────────────────────────────────

@app.route('/dashboard')
@login_required
def dashboard():
    user      = User.query.get(session['user_id'])
    analyses  = Analysis.query.filter_by(user_id=user.id).order_by(Analysis.created_at.desc()).all()
    return render_template('dashboard.html', user=user, analyses=analyses)

# ─── API: Active Users ────────────────────────────────────────────────────────

@app.route('/api/active-users')
@login_required
def active_users():
    users = User.query.filter_by(is_active=True).all()
    data  = [{'military_id': u.military_id, 'post': u.post,
               'last_login': u.last_login.strftime('%Y-%m-%d %H:%M') if u.last_login else 'N/A'}
             for u in users]
    return jsonify(data)

# ─── Video Upload & Analysis ──────────────────────────────────────────────────

@app.route('/api/upload-video', methods=['POST'])
@login_required
def upload_video():
    if 'video' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    file = request.files['video']
    if not file or not allowed_video(file.filename):
        return jsonify({'error': 'Invalid file type'}), 400

    filename  = secure_filename(file.filename)
    timestamp = datetime.utcnow().strftime('%Y%m%d%H%M%S')
    filename  = f"{timestamp}_{filename}"
    filepath  = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)

    analysis = Analysis(user_id=session['user_id'], filename=filename, status='queued', analysis_type='video')
    db.session.add(analysis)
    db.session.commit()

    # Run detection in background thread
    thread = threading.Thread(target=run_video_detection, args=(analysis.id, filepath), daemon=True)
    thread.start()

    return jsonify({'analysis_id': analysis.id, 'status': 'queued'})

@app.route('/api/upload-image', methods=['POST'])
@login_required
def upload_image():
    if 'image' not in request.files:
        return jsonify({'error': 'No file provided'}), 400
    file = request.files['image']
    if not file or not allowed_image(file.filename):
        return jsonify({'error': 'Invalid image type'}), 400

    filename  = secure_filename(file.filename)
    timestamp = datetime.utcnow().strftime('%Y%m%d%H%M%S')
    filename  = f"IMG_{timestamp}_{filename}"
    filepath  = os.path.join(app.config['UPLOAD_FOLDER'], filename)
    file.save(filepath)

    analysis = Analysis(user_id=session['user_id'], filename=filename, status='queued', analysis_type='image')
    db.session.add(analysis)
    db.session.commit()

    # Run detection in background thread
    thread = threading.Thread(target=run_image_detection, args=(analysis.id, filepath), daemon=True)
    thread.start()

    return jsonify({'analysis_id': analysis.id, 'status': 'queued'})

def run_video_detection(analysis_id, filepath):
    with app.app_context():
        analysis = Analysis.query.get(analysis_id)
        try:
            analysis.status = 'processing'
            db.session.commit()
            from detector import process_video
            results = process_video(filepath, analysis_id, db, Analysis)
            analysis.results      = json.dumps(results)
            analysis.status       = 'done'
            analysis.completed_at = datetime.utcnow()
        except Exception as e:
            analysis.status  = 'error'
            analysis.results = json.dumps({'error': str(e)})
        db.session.commit()

def run_image_detection(analysis_id, filepath):
    with app.app_context():
        analysis = Analysis.query.get(analysis_id)
        try:
            analysis.status = 'processing'
            db.session.commit()
            from detector import process_image
            results = process_image(filepath, analysis_id, db, Analysis)
            analysis.results      = json.dumps(results)
            analysis.status       = 'done'
            analysis.completed_at = datetime.utcnow()
        except Exception as e:
            print(f"[RunImageDetection] Error: {e}")
            analysis.status  = 'error'
            analysis.results = json.dumps({'error': str(e)})
        db.session.commit()

@app.route('/api/analysis/<int:analysis_id>')
@login_required
def get_analysis(analysis_id):
    a = Analysis.query.get_or_404(analysis_id)
    if a.user_id != session['user_id']:
        return jsonify({'error': 'Unauthorized'}), 403
    results = json.loads(a.results) if a.results else {}
    return jsonify({
        'id':            a.id,
        'filename':      a.filename,
        'status':        a.status,
        'type':          a.analysis_type,
        'total_frames':  a.total_frames,
        'frames_done':   a.frames_done,
        'results':      results,
        'created_at':   a.created_at.strftime('%Y-%m-%d %H:%M'),
        'completed_at': a.completed_at.strftime('%Y-%m-%d %H:%M') if a.completed_at else None
    })

@app.route('/api/analysis/<int:analysis_id>/progress')
@login_required
def get_progress(analysis_id):
    a = Analysis.query.get_or_404(analysis_id)
    pct = 0
    if a.total_frames > 0:
        pct = int((a.frames_done / a.total_frames) * 100)
    return jsonify({'status': a.status, 'progress': pct,
                    'frames_done': a.frames_done, 'total_frames': a.total_frames})

@app.route('/uploads/<filename>')
@login_required
def serve_upload(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

if __name__ == '__main__':
    app.run(debug=True, port=8080)
