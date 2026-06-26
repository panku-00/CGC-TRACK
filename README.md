# CGC University Bus Tracking & Fee Management System

A production-grade, real-time bus tracking and transport fee management web application designed for CGC University. The system enables riders (students) to track buses in real-time, view their fee dashboards, and print receipts, while allowing administrators to manage routes, track active buses, approve registrations, and log payments.

---

## 🚀 Key Features

### 🚌 Real-Time Bus Tracking & Maps
- **Live Interactive Maps**: Powered by **Leaflet** with custom bus icons and real-time path rendering.
- **WebSocket Integration**: Real-time location updates using **Socket.io** so students can see exactly where their bus is.
- **Driver Tracker App**: Dedicated client interface for drivers/trackers to broadcast GPS coordinates.

### 💳 Fee Management Module (Rider & Admin Views)
- **Automatic Fee Billing**: Upon admin approval, riders are billed automatically based on their enrolled route's bus fee.
- **Dynamic Fee Dashboard**: Summary cards showing **Total Fee**, **Amount Paid**, **Pending Balance**, and **Account Status** styled in an elegant, responsive design.
- **Payment Collection System**: Admin modal to record cash, card, or UPI payments with full balance recalculation and overpayment protection.
- **Downloadable/Printable PDF Receipts**: Sleek, printable payment receipts styled with grid layouts and auto-generated verification **QR Codes**.
- **Real-Time Notification Logs**: Live database-driven alerts notifying students instantly when payments are logged.

### 🔐 Authentication & Security
- **Roll Number Identification**: User login and registration based on unique **Roll Numbers / Employee IDs** instead of emails.
- **Role-Based Access Control (RBAC)**: Secure access division for `Riders`, `Trackers`, `Volunteers`, and `Admins`.
- **JWT & Encryption**: Passwords securely hashed with **bcryptjs** (12 rounds) and session state managed via secure JSON Web Tokens.

### 📊 Admin Analytics & Utilities
- **Transport Financial Analytics**: Key metrics showing total collections, pending debt, and status counters (Paid, Pending, Partially Paid).
- **Data Export**: Single-click Excel-compatible **CSV Export** for transport financial reporting.
- **Route CRUD Management**: Interactive dashboard to view, add, or update routes, distances, and route-specific bus fees.
- **Audit Logging**: Comprehensive admin activity tracking log.

---

## 🛠️ Technology Stack

### Frontend (Client)
- **Core Library**: React (v19)
- **Build Tool**: Vite (v8)
- **Styling**: Tailwind CSS (v4)
- **Animations**: GSAP (GreenSock) & Framer Motion
- **3D Graphics**: Three.js (for the interactive home route gallery)
- **State Management**: Redux Toolkit & React-Redux
- **Routing**: React Router DOM (v7)
- **Map Engine**: React Leaflet & Leaflet.js
- **Icons**: Lucide React

### Backend (Server)
- **Runtime**: Node.js
- **Framework**: Express.js
- **Database ORM**: Mongoose (MongoDB)
- **Real-Time Communication**: Socket.io
- **Security**: jsonwebtoken, bcryptjs
- **Utility**: uuid, dotenv

---

## 📁 Repository Structure

```text
CGCBUS/
├── client/                 # React Frontend Application
│   ├── public/             # Static public assets (logos, pictures)
│   ├── src/
│   │   ├── components/     # UI, Auth, Map, and Common Components
│   │   ├── pages/          # Pages (Admin, BusFee, Tracker, LoginPage, etc.)
│   │   ├── services/       # Axios API client setup
│   │   ├── store/          # Redux slices and configuration
│   │   ├── styles/         # CSS layouts and custom animations
│   │   ├── utils/          # Mock data and parsing utilities
│   │   ├── App.jsx         # App router and layouts
│   │   └── main.jsx        # App entry point
│   ├── package.json
│   └── vite.config.js
│
├── server/                 # Express Backend Server
│   ├── src/
│   │   ├── db/
│   │   │   ├── models/     # Mongoose Schemas (User, Route, FeeRecord, etc.)
│   │   │   └── db.js       # MongoDB connection & default seed setup
│   │   ├── middleware/     # JWT Auth, Admin checks, and Audit logging
│   │   ├── routes/         # Express API route endpoints
│   │   └── index.js        # Server entry point & Socket.io initialization
│   ├── .env.example        # Environment variables template
│   └── package.json
│
└── .gitignore              # Production-grade Git ignore safety list
```

---

## ⚙️ Environment Configuration

### Backend Setup (`server/.env`)
Create a `.env` file in the `server` directory and configure the variables:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/cgcbus?retryWrites=true&w=majority
JWT_SECRET=your_jwt_signing_secret_here
```

---

## 🚀 Running the Application Locally

### Step 1: Install Dependencies
Open your terminal and run install commands in both client and server directories:

```bash
# Install Server dependencies
cd server
npm install

# Install Client dependencies
cd ../client
npm install
```

### Step 2: Seed & Run Server
Run the Express backend:

```bash
cd server
npm run dev
```
*Note: On the first boot, Mongoose will automatically connect to MongoDB, seed the default routes with the updated pricing, and create a permanent Admin account:*
- **Username (Roll Number)**: `admin`
- **Password**: `admin123`

### Step 3: Run Client
Run the Vite development server:

```bash
cd client
npm run dev
```
The client app will be accessible at: **`http://localhost:5173`**

---

## 🚌 Default Route Seeding Details

When the database initializes, the following routes and fees are seeded by default:

| Route ID | Route Name | Enroute Stop Summary | Default Fee (Annual) |
|---|---|---|---|
| **Route 1** | Route 1: Patiala to CGC | Thapar University ↔ Dukhniwaran Sahib ↔ CGC Jhanjeri | **₹50,000** |
| **Route 2** | Route 2: Ludhiana to CGC | Ludhiana ISBT ↔ Khanna ↔ Sirhind ↔ CGC Jhanjeri | **₹55,000** |
| **Route 3** | Route 3: Chandigarh to CGC | Sector 17 ↔ ISBT 43 ↔ Mohali ↔ CGC Jhanjeri | **₹60,000** |
| **Route 4** | Route 4: Ambala to CGC | Ambala City ↔ Lalru ↔ Dera Bassi ↔ CGC Jhanjeri | **₹45,000** |
| **Route 5** | Route 5: Ropar to CGC | Ropar Bus Stand ↔ Kurali ↔ Kharar ↔ CGC Jhanjeri | **₹40,000** |

---

## 🔒 GitHub & Production Safety
A comprehensive root-level `.gitignore` is configured to prevent pushing sensitive variables and build outputs to GitHub:
- Excludes development environment files (`.env`, `.env.local`)
- Excludes dependency directories (`node_modules`)
- Excludes local build directories (`client/dist`)
- Excludes OS cache files (`Thumbs.db`, `.DS_Store`) and log dumps.
