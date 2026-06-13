# Pharma IMS — Complete Setup Guide

## Tech Stack
- **Electron** — Desktop shell (cross-platform)
- **React + Vite** — Frontend UI
- **Node.js + Express** — API backend (runs inside Electron)
- **MySQL** — Local database
- **Sequelize** — ORM

---

## Prerequisites (Install These First)

### 1. Node.js (v18+)
Download from: https://nodejs.org
```
node -v   # should show v18+
npm -v    # should show v9+
```

### 2. MySQL
**Windows**: Install XAMPP (easiest) → https://www.apachefriends.org
- Or MySQL Community Server → https://dev.mysql.com/downloads/mysql/

**Mac**: 
```bash
brew install mysql
brew services start mysql
```

**Linux (Ubuntu)**:
```bash
sudo apt install mysql-server
sudo systemctl start mysql
```

### 3. Git
https://git-scm.com

---

## Step 1 — Clone / Extract Project

```bash
# If you have the zip:
unzip pharma-ims.zip
cd pharma-ims

# Or clone from git:
git clone <your-repo-url>
cd pharma-ims
```

---

## Step 2 — Install Dependencies

```bash
npm install
```

This installs everything: Electron, React, Express, Sequelize, MySQL2, etc.

---

## Step 3 — Configure Database

### Create MySQL Database

Open MySQL (XAMPP → phpMyAdmin, or MySQL Workbench, or terminal):

```sql
CREATE DATABASE pharma_ims CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### Create .env file

```bash
cp .env.example .env
```

Open `.env` and update:
```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=pharma_ims
DB_USER=root
DB_PASS=           # your MySQL root password (blank if XAMPP default)
JWT_SECRET=change-this-to-a-long-random-string-in-production
```

---

## Step 4 — Run Database Migration

```bash
npm run db:migrate
```

This creates all tables (medicines, stock, sales, purchases, suppliers, notifications, users).

---

## Step 5 — Seed Default Data

```bash
npm run db:seed
```

This creates:
- Admin user: `admin@pharmacy.com` / password: `admin123`
- One sample supplier

---

## Step 6 — Run in Development Mode

```bash
npm run dev
```

This starts 3 processes simultaneously:
1. **Vite dev server** → React UI at `http://localhost:5173`
2. **Express API** → at `http://localhost:5000`
3. **Electron** → Opens the desktop window pointing to Vite

> Wait ~5 seconds for all 3 to start. The Electron window opens automatically.

---

## Step 7 — First Login

Use these credentials in the app:
- **Email**: `admin@pharmacy.com`
- **Password**: `admin123`

> ⚠️ Change password via Settings after first login!

---

## Bulk Upload — How It Works

### Medicine Data Upload
1. Go to **Bulk Upload** page
2. Click **Download Template** → opens Excel template
3. Fill in your medicine data in the template
4. Drag & drop or click to upload the file
5. Choose mode:
   - **Upsert**: Insert new + update existing (recommended)
   - **Insert only**: Skip duplicates
6. Click Upload

**Supported formats**: `.csv`, `.xlsx`, `.xls` (max 20MB, 50,000 rows)

### Column Mapping (auto-detected)
The system auto-maps these column names:
| Your Column Name | Maps To |
|---|---|
| `name` | Medicine name |
| `price` or `price(₹)` | MRP price |
| `manufacturer_name` | Manufacturer |
| `type` | Medicine type |
| `is_discontinued` | TRUE/FALSE |
| `therapeutic_class` | Class |
| `short_composition1` | Composition 1 |
| `short_composition2` | Composition 2 |
| `consolidated_side_effects` | Side effects |
| `use0` through `use4` | Usage fields |
| `substitute0` through `substitute4` | Substitutes |

### Stock Bulk Update
- Upload a file with `medicine_id`, `quantity`, `batch_no`, `expiry_date`
- Updates existing stock records in bulk

---

## Building for Production / Demo

### Build the React frontend
```bash
npm run build
```

### Build Windows installer (.exe)
```bash
npm run build:win
```
Output: `dist-electron/Pharma IMS Setup.exe`

### Build Mac DMG
```bash
npm run build:mac
```
Output: `dist-electron/Pharma IMS.dmg`

> The installer bundles the entire app. The end user only needs to:
> 1. Install MySQL
> 2. Run the installer
> 3. Configure `.env` (or you can pre-bundle a config)

---

## Sharing for Demo (Without Full Install)

### Option A — Run API separately (web demo)
```bash
# Start just the API server
npm run dev:api

# Start just the React frontend
npm run dev:renderer
```
Then share `http://localhost:5173` on your local network.

### Option B — ngrok tunnel (share with anyone)
```bash
# Install ngrok: https://ngrok.com
npx ngrok http 5173
```
Ngrok gives you a public URL to share for demo.

### Option C — Build .exe and share
```bash
npm run build:win
```
Send the `.exe` file. User installs MySQL, runs `.exe`, done.

---

## Project Structure

```
pharma-ims/
├── electron/
│   ├── main.js          # Electron main process
│   └── preload.js       # Secure bridge to renderer
│
├── src/
│   ├── main/            # Node.js / Express backend
│   │   ├── config/
│   │   │   ├── database.js    # Sequelize MySQL connection
│   │   │   └── models.js      # All DB models & associations
│   │   ├── controllers/       # Business logic
│   │   │   ├── medicineController.js
│   │   │   ├── salesController.js    # Atomic sell + stock deduction
│   │   │   ├── purchaseController.js # Atomic buy + stock increase
│   │   │   ├── uploadController.js   # Bulk CSV/Excel import
│   │   │   └── dashboardController.js
│   │   ├── middleware/
│   │   │   ├── auth.js        # JWT authentication
│   │   │   ├── errorHandler.js
│   │   │   ├── rateLimiter.js
│   │   │   └── validate.js
│   │   ├── routes/            # Express routes
│   │   ├── utils/
│   │   │   ├── logger.js      # Winston logging
│   │   │   ├── fileUpload.js  # Multer config
│   │   │   └── notificationEngine.js  # Auto-checks every hour
│   │   └── server.js          # Express app entry
│   │
│   └── renderer/        # React frontend
│       ├── pages/             # One file per page
│       ├── components/        # Reusable components
│       ├── store/             # Zustand state
│       ├── utils/api.js       # Axios with auth interceptor
│       └── styles/globals.css
│
├── scripts/
│   ├── migrate.js       # Create/update DB tables
│   └── seed.js          # Create default admin + data
│
├── .env.example         # Copy to .env and fill values
├── package.json
└── vite.config.js
```

---

## Security Features

- JWT auth (12h expiry) on all API routes
- Role-based access: `admin > manager > staff`
- Rate limiting (500 req/15min general, 20 req/15min login)
- Helmet.js security headers
- Electron contextIsolation + no nodeIntegration in renderer
- Input validation with express-validator
- SQL injection protection via Sequelize ORM
- Soft deletes (paranoid mode) — data never permanently lost

---

## Notification System

The notification engine runs automatically every hour and checks:
1. **Low stock** — quantity ≤ min_threshold → Warning/Critical
2. **Out of stock** — quantity = 0 → Critical (reorder alert)
3. **Expiring within 30 days** → Warning
4. **Expiring within 7 days** → Critical
5. **Already expired (but still in stock)** → Critical

Notifications appear as a badge count in the sidebar.

---

## Common Issues

### MySQL connection error
- Make sure MySQL is running (XAMPP → Start MySQL)
- Check `DB_PASS` in `.env` matches your MySQL root password
- Try: `mysql -u root -p` to verify credentials

### Port 5000 in use
Change `API_PORT=5001` in `.env`

### Electron won't open
Make sure Vite started first. Run `npm run dev:renderer` separately and wait for "ready" before running `npm run dev:electron`.

### Bulk upload fails
- Check column headers match the template exactly
- Max file size is 20MB
- Max 50,000 rows per upload
- Date format should be YYYY-MM-DD

---

## Default Credentials
| Role | Email | Password |
|---|---|---|
| Admin | admin@pharmacy.com | admin123 |

**Change the password immediately after first login!**
