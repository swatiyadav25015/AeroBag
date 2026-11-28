import os
import random
from datetime import datetime
from flask import Flask, render_template, request, jsonify, session, redirect, url_for
import firebase_admin
from firebase_admin import credentials, firestore, auth
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__)
# Replace this with a robust random key for session encryption
app.secret_key = "aerobag_super_secure_secret_key"

# Initialize Firebase Admin SDK
# Note: Place your downloaded serviceAccountKey.json in the same root folder!
try:
    cred = credentials.Certificate("serviceAccountKey.json")
    firebase_admin.initialize_app(cred)
    db = firestore.client()
    print("Firebase connected successfully!")
except Exception as e:
    print(f"Error initializing Firebase SDK. Verify serviceAccountKey.json exists: {e}")
    db = None

# Custom authentication decorator
def login_required(f):
    from functools import wraps
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            return redirect(url_for('auth_page'))
        return f(*args, **kwargs)
    return decorated_function

# ==========================================
# PAGE ROUTING
# ==========================================

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/auth')
def auth_page():
    if 'user_id' in session:
        if session.get('role') == 'admin':
            return redirect(url_for('admin_dashboard'))
        return redirect(url_for('customer_dashboard'))
    return render_template('auth.html')

@app.route('/dashboard')
@login_required
def customer_dashboard():
    if session.get('role') == 'admin':
        return redirect(url_for('admin_dashboard'))
    return render_template('dashboard.html')

@app.route('/admin')
@login_required
def admin_dashboard():
    if session.get('role') != 'admin':
        return redirect(url_for('customer_dashboard'))
    return render_template('admin.html')

# ==========================================
# API ENDPOINTS: AUTHENTICATION
# ==========================================

@app.route('/api/register', methods=['POST'])
def register():
    if not db:
        return jsonify({"error": "Database offline"}), 500
    
    data = request.get_json()
    name = data.get('name')
    email = data.get('email', '').strip().lower()
    password = data.get('password')
    phone = data.get('phone', '')

    if not name or not email or not password:
        return jsonify({"error": "Missing fields"}), 400

    try:
        # Check if the user already exists in FireStore Users
        user_ref = db.collection('users').document(email)
        user_doc = user_ref.get()
        if user_doc.exists:
            return jsonify({"error": "User with this email already exists"}), 400

        # Password Hash Security
        hashed_password = generate_password_hash(password)
        
        # User record
        user_data = {
            "name": name,
            "email": email,
            "password": hashed_password,
            "phone": phone,
            "role": "customer", # default user
            "created_at": datetime.utcnow().isoformat()
        }
        
        user_ref.set(user_data)
        return jsonify({"success": "Registration successful"}), 201

    except Exception as e:
        return jsonify({"error": f"Error saving data: {str(e)}"}), 500

@app.route('/api/login', methods=['POST'])
def login():
    if not db:
        return jsonify({"error": "Database offline"}), 500

    data = request.get_json()
    email = data.get('email', '').strip().lower()
    password = data.get('password')

    try:
        user_ref = db.collection('users').document(email)
        user_doc = user_ref.get()
        if not user_doc.exists:
            return jsonify({"error": "Invalid email or password"}), 400

        user_data = user_doc.to_dict()
        if not check_password_hash(user_data['password'], password):
            return jsonify({"error": "Invalid email or password"}), 400

        # Create session
        session['user_id'] = email
        session['name'] = user_data.get('name')
        session['role'] = user_data.get('role', 'customer')

        return jsonify({
            "success": "Login successful", 
            "role": session['role']
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/logout')
def logout():
    session.clear()
    return redirect(url_for('index'))

# ==========================================
# API ENDPOINTS: LUGGAGE BOOKINGS
# ==========================================

@app.route('/api/estimate', methods=['POST'])
def estimate_fare():
    data = request.get_json()
    bags = int(data.get('bags', 1))
    weight = float(data.get('weight', 10))
    # Base fee 20 + 5 per bag + 0.5 per kg over 10kg
    base_fee = 20
    bag_fee = (bags - 1) * 5 if bags > 1 else 0
    weight_fee = (weight - 10) * 0.5 if weight > 10 else 0
    total = base_fee + bag_fee + weight_fee
    return jsonify({"estimated_fare": round(total, 2)})

@app.route('/api/bookings', methods=['POST'])
@login_required
def create_booking():
    if not db:
        return jsonify({"error": "Database offline"}), 500

    data = request.get_json()
    try:
        booking_id = f"AB-{random.randint(1000, 9999)}"
        # Check uniqueness of ID
        while db.collection('bookings').document(booking_id).get().exists:
             booking_id = f"AB-{random.randint(1000, 9999)}"

        bags = int(data.get('bags', 1))
        weight = float(data.get('weight', 10))
        
        # Exact Fare check
        base_fee = 20
        bag_fee = (bags - 1) * 5 if bags > 1 else 0
        weight_fee = (weight - 10) * 0.5 if weight > 10 else 0
        fare = round(base_fee + bag_fee + weight_fee, 2)

        booking_data = {
            "booking_id": booking_id,
            "email": session['user_id'],
            "name": session['name'],
            "pickup_airport": data.get('airport'),
            "terminal": data.get('terminal'),
            "drop_address": data.get('address'),
            "pickup_time": data.get('pickup_time'),
            "bags": bags,
            "weight": weight,
            "fare": fare,
            "status": "Pending",  # Pending, Assigned, Picked Up, Out for Delivery, Delivered
            "agent_name": "",
            "agent_phone": "",
            "otp": str(random.randint(1000, 9999)), # Delivery security verification code
            "created_at": datetime.utcnow().isoformat()
        }

        db.collection('bookings').document(booking_id).set(booking_data)
        return jsonify({"success": "Booking registered", "booking_id": booking_id}), 201

    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/customer/bookings', methods=['GET'])
@login_required
def get_customer_bookings():
    if not db:
        return jsonify({"error": "Database offline"}), 500
        
    try:
        bookings_ref = db.collection('bookings').where('email', '==', session['user_id']).stream()
        bookings = [doc.to_dict() for doc in bookings_ref]
        # Sort bookings by creation timestamp descending safely
        bookings.sort(key=lambda x: x.get('created_at', ''), reverse=True)
        return jsonify({"bookings": bookings}), 200
    except Exception as e:
         return jsonify({"error": str(e)}), 500

# ==========================================
# API ENDPOINTS: ADMIN & AGENTS
# ==========================================

@app.route('/api/admin/bookings', methods=['GET'])
@login_required
def get_all_bookings():
    if session.get('role') != 'admin':
        return jsonify({"error": "Access denied"}), 403
    if not db:
        return jsonify({"error": "Database offline"}), 500
        
    try:
        bookings_ref = db.collection('bookings').stream()
        bookings = [doc.to_dict() for doc in bookings_ref]
        bookings.sort(key=lambda x: x.get('created_at', ''), reverse=True)
        return jsonify({"bookings": bookings}), 200
    except Exception as e:
         return jsonify({"error": str(e)}), 500

@app.route('/api/admin/bookings/<booking_id>', methods=['PATCH'])
@login_required
def update_booking(booking_id):
    if session.get('role') != 'admin':
        return jsonify({"error": "Access denied"}), 403
    if not db:
        return jsonify({"error": "Database offline"}), 500

    data = request.get_json()
    try:
        booking_ref = db.collection('bookings').document(booking_id)
        booking_doc = booking_ref.get()
        if not booking_doc.exists:
            return jsonify({"error": "Booking not found"}), 404

        update_fields = {}
        if 'status' in data:
            update_fields['status'] = data['status']
        if 'agent_name' in data:
            update_fields['agent_name'] = data['agent_name']
        if 'agent_phone' in data:
            update_fields['agent_phone'] = data['agent_phone']

        if update_fields:
            booking_ref.update(update_fields)

        return jsonify({"success": "Booking updated successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)