import cv2
import requests
import base64
import json
from collections import defaultdict

ROBOFLOW_API_KEY = "6Q2ZAz2HCf2AHUfNOukH"
MODEL_ENDPOINT   = "military-equipment-detection-fwczp/1"
ROBOFLOW_URL     = f"https://detect.roboflow.com/{MODEL_ENDPOINT}"

CONFIDENCE_THRESHOLD = 0.35
FRAME_SKIP           = 5   # Analyze every Nth frame for speed


def encode_frame(frame):
    """Encode OpenCV frame to base64 JPEG."""
    _, buffer = cv2.imencode('.jpg', frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return base64.b64encode(buffer).decode('utf-8')


def detect_frame(frame):
    """Send a single frame to Roboflow inference API and return detections."""
    b64 = encode_frame(frame)
    try:
        resp = requests.post(
            ROBOFLOW_URL,
            params={'api_key': ROBOFLOW_API_KEY, 'confidence': int(CONFIDENCE_THRESHOLD * 100)},
            data=b64,
            headers={'Content-Type': 'application/x-www-form-urlencoded'},
            timeout=30
        )
        resp.raise_for_status()
        return resp.json().get('predictions', [])
    except Exception as e:
        print(f"[Detector] API error: {e}")
        return []


def process_video(filepath, analysis_id, db, Analysis):
    """
    Process video frame-by-frame.
    Returns aggregated detection results dict.
    """
    cap = cv2.VideoCapture(filepath)
    if not cap.isOpened():
        raise ValueError(f"Cannot open video: {filepath}")

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps          = cap.get(cv2.CAP_PROP_FPS) or 25

    # Update total_frames in DB
    with db.session.begin_nested() if False else db.session.no_autoflush:
        a = Analysis.query.get(analysis_id)
        a.total_frames = total_frames
        db.session.commit()

    equipment_counts   = defaultdict(int)   # class_name -> total detections
    equipment_frames   = defaultdict(set)   # class_name -> set of frame indices
    frame_detections   = []                 # [{frame, detections:[...]}]
    frame_index        = 0
    analyzed_count     = 0

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break

            frame_index += 1

            # Update progress every 10 analyzed frames
            if frame_index % (FRAME_SKIP * 10) == 0:
                a = Analysis.query.get(analysis_id)
                a.frames_done = frame_index
                db.session.commit()

            # Skip frames for speed
            if frame_index % FRAME_SKIP != 0:
                continue

            preds = detect_frame(frame)
            analyzed_count += 1

            frame_data = {'frame': frame_index, 'time': round(frame_index / fps, 2), 'detections': []}
            for pred in preds:
                cls  = pred.get('class', 'unknown')
                conf = pred.get('confidence', 0)
                if conf >= CONFIDENCE_THRESHOLD:
                    equipment_counts[cls] += 1
                    equipment_frames[cls].add(frame_index)
                    frame_data['detections'].append({'class': cls, 'confidence': round(conf, 3),
                                                     'x': pred.get('x'), 'y': pred.get('y'),
                                                     'width': pred.get('width'), 'height': pred.get('height')})

            if frame_data['detections']:
                frame_detections.append(frame_data)

    finally:
        cap.release()

    # Final progress update
    a = Analysis.query.get(analysis_id)
    a.frames_done = total_frames
    db.session.commit()

    # Build summary
    equipment_summary = []
    for cls, count in sorted(equipment_counts.items(), key=lambda x: -x[1]):
        equipment_summary.append({
            'class':        cls,
            'total_count':  count,
            'frames_seen':  len(equipment_frames[cls]),
            'first_seen':   min(equipment_frames[cls]) if equipment_frames[cls] else 0,
            'last_seen':    max(equipment_frames[cls]) if equipment_frames[cls] else 0
        })

    return {
        'summary':          equipment_summary,
        'frame_detections': frame_detections[-200:],   # last 200 for payload size
        'total_frames':     total_frames,
        'analyzed_frames':  analyzed_count,
        'fps':              round(fps, 2),
        'unique_equipment': len(equipment_counts)
    }

def process_image(filepath, analysis_id, db, Analysis):
    """
    Process a single image for equipment detection.
    """
    frame = cv2.imread(filepath)
    if frame is None:
        raise ValueError(f"Cannot open image: {filepath}")

    # Update DB info
    a = Analysis.query.get(analysis_id)
    a.total_frames = 1
    a.frames_done = 1
    db.session.commit()

    preds = detect_frame(frame)
    
    equipment_counts = defaultdict(int)
    detections = []

    for pred in preds:
        cls = pred.get('class', 'unknown')
        conf = pred.get('confidence', 0)
        if conf >= CONFIDENCE_THRESHOLD:
            equipment_counts[cls] += 1
            detections.append({
                'class': cls, 'confidence': round(conf, 3),
                'x': pred.get('x'), 'y': pred.get('y'),
                'width': pred.get('width'), 'height': pred.get('height')
            })

    equipment_summary = []
    for cls, count in sorted(equipment_counts.items(), key=lambda x: -x[1]):
        equipment_summary.append({
            'class': cls,
            'total_count': count,
            'frames_seen': 1,
            'first_seen': 1,
            'last_seen': 1
        })

    return {
        'summary': equipment_summary,
        'frame_detections': [{'frame': 1, 'time': 0, 'detections': detections}],
        'total_frames': 1,
        'analyzed_frames': 1,
        'unique_equipment': len(equipment_counts)
    }

