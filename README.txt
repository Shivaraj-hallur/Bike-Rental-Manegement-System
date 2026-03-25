Bike Rental — MySQL + Themes
===========================

This package uses MySQL for persistence. Based on your inputs, default DB credentials are:
 - MySQL user: root
 - MySQL password: (blank)
 - Database name: bike_rental_db

If your MySQL uses a password change these environment variables before running:
 - DB_USER, DB_PASS, DB_NAME, DB_HOST

How to run (Windows CMD)
------------------------
1. Extract the ZIP and open CMD in the extracted folder (where server.js is).

2. Install Node dependencies:
   npm install

3. Ensure MySQL server is running. Create the database (server will auto-create if the user has privileges),
   or create manually:
   mysql -u root -p
   # then in MySQL shell:
   CREATE DATABASE IF NOT EXISTS bike_rental_db;
   EXIT;

4. Start server (you can pass DB credentials via env vars if different):
   # if your root has no password:
   npm start
   # if password exists:
   set DB_USER=root
   set DB_PASS=yourpassword
   set DB_NAME=bike_rental_db
   npm start

5. Open browser: http://localhost:3001
   - Login: admin@example.com / admin
   - Admin page: Add/delete bikes, upload images
   - Create bookings, view history, confirm payments, print bills, track by booking id
   - Theme switcher (top-left) lets you toggle animated gradients and image backgrounds

Notes
-----
- Server creates DB & tables on first run (if user has privileges).
- Images uploaded via admin are stored in /uploads folder.
- Tracking uses deterministic fallback; to use real GPS, implement a location-update endpoint storing coordinates.

Enjoy!
