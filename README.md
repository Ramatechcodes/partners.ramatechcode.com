# Ramatechcode Lab & Tech — Partnership & Learner Portal

A full website + portal for Ramatechcode Lab & Tech: a public landing page, a
registration/login portal for **partner schools** and **individual learners**
(students, payments with references, complaints, location sharing), and an admin
dashboard (members overview, branches, live location map, all payments, complaint replies).

## Fees

| Account type | Fee |
|---|---|
| Individual learner | **₦5,000 per month** |
| Partner school | **₦4,000 per student, per month** |

Fees live in `server/config/business.js` (and the matching `public/js/site-data.js`).
Change them in both places.

## Branches

| Branch | Address |
|---|---|
| Head Office | Meiran, Abule Egba, Lagos State |
| Ijoko Road Branch | Ijoko Road, Sango Ota |
| Lusada Branch | Back of Petrocam, Lusada, Igbesa |

Also defined in both `server/config/business.js` and `public/js/site-data.js`.
Every member picks a branch at registration (editable later in their profile).

## Stack

- **Frontend:** plain HTML, CSS, JavaScript (no build step) — `/public`
- **Backend:** Node.js + Express — `/server`
- **Database:** MongoDB (Atlas recommended) via Mongoose
- **Payments:** Flutterwave inline checkout + server-side verification + webhook
- **Map:** Leaflet.js + OpenStreetMap (no API key required)

## 1. Backend setup

```bash
cd server
npm install
cp .env.example .env
```

| Variable | Where to get it |
|---|---|
| `MONGO_URI` | MongoDB Atlas → Connect → Drivers |
| `JWT_SECRET` | Any long random string |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | First admin login — created automatically on first boot |
| `FLW_PUBLIC_KEY` / `FLW_SECRET_KEY` | Flutterwave Dashboard → Settings → API Keys |
| `FLW_SECRET_HASH` | Flutterwave Dashboard → Settings → Webhooks |
| `CLIENT_URL` | Where your frontend is hosted, for CORS |

```bash
npm run dev      # with nodemon
# or
npm start
```

`node server.js` also works from the project root (it just loads `server/server.js`).

**Upgrading an existing database:** on boot the server automatically marks every
existing account as a `school` and assigns it to the Head Office branch. Old
payments keep working — their single "month for" value is shown as 1 month.
Change a school's branch in the Members tab afterwards if needed.

## 2. Flutterwave webhook

Set the webhook URL in your Flutterwave dashboard to
`https://your-backend-domain.com/api/payments/webhook` with a secret hash matching
`FLW_SECRET_HASH`. The webhook is a backup; the primary confirmation is
`/api/payments/verify`, which re-checks the transaction with Flutterwave.

## 3. How it works

- **Register** (`register.html`): choose *A school* or *An individual*.
  - Schools: school name/type, contact person, branch, address, phone, email, password.
  - Individuals: full name, gender, date of birth, occupation, education level,
    course of interest, emergency contact, branch, address, phone, email, password.
    (`register.html?type=individual` preselects the individual form.)
- **Dashboard** (`dashboard.html`): adapts to the account type.
  - Schools get Students, Payments, Complaints, School profile.
  - Individuals get Payments, Complaints, My profile (their registration details).
  - **Payments:** choose a starting month and **how many months** (1–12). Schools also enter
    **how many students**. The amount auto-calculates (₦4,000 × students × months, or
    ₦5,000 × months) and can still be edited for part payments. Every payment gets a unique
    `RTC-...` reference.
  - **Payment history** shows: reference + Flutterwave transaction ID, remittance (amount
    confirmed received, with payment method), months paid (count and range), students
    covered (schools), status and date.
- **Admin** (`admin-login.html` → `admin.html`):
  - Overview: schools, individuals, school students, revenue, open complaints, map.
  - **Members & map:** schools and individuals with filters by type and branch, months paid,
    revenue, a **Details** popup (full individual registration or school details), approve/suspend.
  - **Branches:** per-branch schools, individuals, students, months paid and revenue.
  - **All payments:** same history columns across everyone, filterable by type, branch and status,
    with a totals line.
  - Complaints with reply + status workflow.

## 4. Data model

- `School` — one account model for both types (`accountType: school | individual`). For an
  individual, `schoolName`/`contactName` hold their full name and the `individual` sub-document
  holds the registration details. Also: `branch`, hashed password, status, GPS location.
- `Student` — belongs to a school.
- `Payment` — reference, Flutterwave transaction id, `amount`, `expectedAmount`, `amountRemitted`,
  `paymentMethod`, `months[]`, `monthsCount`, `coversStudents`, plus a snapshot of `accountType`
  and `branch`.
- `Complaint`, `Admin` — unchanged.

## 5. Security notes for production

- Passwords are hashed with bcrypt; JWTs protect every private route.
- Payments are verified server-side against Flutterwave (amount, currency, reference).
- Use live Flutterwave keys only after full testing with test cards.
- Serve over HTTPS — browsers block Geolocation on plain HTTP.
