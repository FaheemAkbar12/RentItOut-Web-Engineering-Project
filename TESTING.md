# 🧪 RentItOut — Testing Guide

## Overview

This document describes manual testing procedures for
RentItOut's rental and travel-sharing features.

## 1. Testing Environment

- Browser: Chrome, Firefox or Microsoft Edge
- Frontend: HTML, CSS and JavaScript
- Frontend storage: LocalStorage
- Backend: Node.js and Express
- Database: MongoDB

## 2. Rental System Testing

### TC-01 — Browse Rental Items

Steps:
1. Open home.html.
2. Navigate to itemlisting.html.
3. Browse available rental items.
4. Apply available search filters.

Expected Result:
Relevant rental items should appear with accurate
pricing, descriptions and availability.

### TC-02 — Add Rental Item

Steps:
1. Navigate to add.html.
2. Enter the required item details.
3. Add an image where supported.
4. Submit the listing.
5. Refresh the listing page.

Expected Result:
The new listing should appear with its saved details.

### TC-03 — Form Validation

Steps:
1. Open the rental item form.
2. Leave required fields empty.
3. Attempt to submit the form.

Expected Result:
Invalid submissions should be prevented.

## 3. Travel Sharing Testing

### TC-04 — Publish a Ride

Steps:
1. Open addride.html.
2. Enter the departure and destination.
3. Specify the travel date and available seats.
4. Submit the ride.

Expected Result:
The ride should appear in the travel listings.

### TC-05 — Browse Available Rides

Steps:
1. Open travel.html.
2. Browse available rides.
3. Inspect departure, destination and fare details.

Expected Result:
Available rides should display their saved information.

## 4. Test Results

| Test ID | Feature | Status |
|---------|---------|--------|
| TC-01 | Browse Items | Not tested |
| TC-02 | Add Item | Not tested |
| TC-03 | Form Validation | Not tested |
| TC-04 | Publish Ride | Not tested |
| TC-05 | Browse Rides | Not tested |

## 5. Backend API Testing

### TC-06 — Backend Health Check

- Start the backend using npm run dev.
- Visit http://localhost:5000/health.
- Verify HTTP status 200 and a success response.

## 6. Responsive Design Testing

### TC-07 — Cross-device Compatibility

| Device | Resolution |
|--------|------------|
| Mobile | 375 × 667 |
| Tablet | 768 × 1024 |
| Desktop | 1920 × 1080 |

Expected Result:
All navigation elements and forms remain accessible
without unintended horizontal scrolling.

## 7. Data Persistence Testing

### TC-08 — LocalStorage Verification

- Create a rental listing.
- Refresh the browser.
- Check whether the listing remains available.

## 8. Additional Test Results

| Test ID | Feature | Status |
|---------|---------|--------|
| TC-06 | API Health | Not tested |
| TC-07 | Responsive Design | Not tested |
| TC-08 | Data Persistence | Not tested |
