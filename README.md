# Online School Management System (OSMS) — Full-Stack Web Prototype

A clean, modern, full-stack **Online School Management System (OSMS)** built for software engineering demonstration and local/cloud deployment. Designed with **direct role-switching tabs (`Admin`, `Teacher`, `Student`)** on the main dashboard so every workflow can be demonstrated immediately without a login wall.

## Core Modules (Full CRUD)

1. **Student & Class Management**
   - Create, read, update, and delete students and classes/sections
   - Assign or reassign students to classes, filter by class/status, search by name/roll number
2. **Teacher & Subject Assignment**
   - Full CRUD for Teachers, Subjects, and Class–Subject–Teacher schedule mappings
3. **Attendance Tracking**
   - Daily Roll Call roster per class & date (`Present`, `Absent`, `Late`, `Excused`, bulk "Mark All Present", remarks)
   - Full CRUD on individual attendance logs (filter by class/date/status, edit, delete)
4. **Marks & Gradebook Management**
   - Single-entry and Bulk Class Gradebook entry modes
   - Live client-side + server-side auto-calculation of **Percentage**, **Letter Grade** (`A+` to `F`), **GPA**, and **Pass/Fail** status
   - Printable **Student Report Card** modal & Student Portal view

## Tech Stack

- **Backend**: Node.js + Express (`server.js`, `src/routes/*`)
- **Database**: SQLite via `sql.js` (pure JS/WASM SQLite persisted to `data/osms.sqlite` — zero native C++ build tools required)
- **Frontend**: Vanilla HTML5, CSS3, and modular ES6 JavaScript served directly by Express (`public/`)

## Quick Start (Local)

```bash
npm install
npm start
```

Or on Windows, double-click `start.bat`.

Then open **http://localhost:3000** in your browser.

## Running Automated API Tests

```bash
npm test
```

## REST API Endpoints

| Module | Endpoints |
| :--- | :--- |
| Dashboard & Demo | `GET /api/health`, `GET /api/dashboard`, `POST /api/demo/reset` |
| Classes | `GET /api/classes`, `POST /api/classes`, `PUT /api/classes/:id`, `DELETE /api/classes/:id` |
| Students | `GET /api/students`, `GET /api/students/:id`, `POST /api/students`, `PUT /api/students/:id`, `DELETE /api/students/:id` |
| Teachers | `GET /api/teachers`, `POST /api/teachers`, `PUT /api/teachers/:id`, `DELETE /api/teachers/:id` |
| Subjects | `GET /api/subjects`, `POST /api/subjects`, `PUT /api/subjects/:id`, `DELETE /api/subjects/:id` |
| Assignments | `GET /api/assignments`, `POST /api/assignments`, `PUT /api/assignments/:id`, `DELETE /api/assignments/:id` |
| Attendance | `GET /api/attendance`, `GET /api/attendance/sheet`, `POST /api/attendance`, `POST /api/attendance/bulk`, `PUT /api/attendance/:id`, `DELETE /api/attendance/:id` |
| Marks & Gradebook | `GET /api/marks`, `GET /api/marks/report-card/:studentId`, `POST /api/marks`, `POST /api/marks/bulk`, `PUT /api/marks/:id`, `DELETE /api/marks/:id` |

## Deployment

### Render (Blueprint)

This repo ships a [`render.yaml`](render.yaml) Blueprint.

1. Push the repo to GitHub.
2. In the Render Dashboard choose **New → Blueprint** and select this repository.
3. Click **Apply**. Render builds with `npm ci`, starts with `npm start`, and health-checks `/api/health`.

Or use the one-click button:

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Debadrita-Design/Online-School-Management-System)

The Blueprint targets the free plan, whose filesystem is ephemeral: the SQLite database resets to the seeded demo data on each deploy or restart. To keep data, move to a paid plan, uncomment the `disk` block in `render.yaml`, and set `OSMS_DB_PATH` to a file under the mount path (for example `/var/data/osms.sqlite`).

### Other hosts

Set `PORT` (defaults to `3000`) and optionally `OSMS_DB_PATH` (defaults to `data/osms.sqlite`) and run `npm start`. Requires Node.js 20 or newer. Compatible with Railway, Fly.io, or any Node.js host.
