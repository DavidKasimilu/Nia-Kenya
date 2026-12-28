# Nia

Nia helps students and graduates in Kenya find jobs, internships and industrial attachments, apply with a CV and follow each application. Employers post listings and review applicants. The Nia team verifies employers and listings.

## Who uses it

| Role | What they can do |
| :--- | :--- |
| Student | Search and save listings, apply, track progress, build a CV, get messages |
| Employer | Register, post listings for approval, review and shortlist applicants, send messages |
| Moderator / Admin | Approve employers and listings, handle reports, manage people, see the sign-up to placement funnel |

## Project structure

Files are named after the folder they are in. All links start with `/`, so serve the site from the repository root (VS Code Live Server works).

| Folder | What is in it |
| :--- | :--- |
| root | `index.html` (home), `404.html` (also forwards old page addresses), `sw.js`, `manifest.webmanifest`, `CNAME` |
| `landing/` | Home page styles and scripts. Add real logos and quotes in `landing-proof.js` |
| `auth/` | Sign in, captcha, password reset |
| `student/` | Opportunities, profile, messages, programs, CV builder |
| `employer/` | Employer dashboard and the public employers page |
| `admin/` | Admin dashboard |
| `listing/` | Public page for one listing |
| `legal/` | Privacy, terms, contact |
| `demo/` | The sample-data demo, `/demo/demo.html` |
| `shared/` | Design system, shared components, `shared-config.js` (gateway address and public key) |
| `database/` | SQL for Supabase |
| `worker/` | Cloudflare Worker gateway (deployed separately) |
| `tools/` | Maintenance scripts |

## Stack

HTML, CSS and plain JavaScript with no build step. Supabase for sign-in, database and file storage, reached through a Cloudflare Worker gateway. Paystack for memberships. Lucide icons. Installable as a web app.

## Database

Run the files in `database/` in number order in Supabase > SQL Editor. They add to an existing Nia database; they do not create the first tables.

Access is enforced in the database with row level security and functions, not by the page code. A person's role comes from `profiles.role`; to make someone an admin, set it there. Admins and moderators can turn on two-step sign-in, and once they have, the database requires it.

CVs belong in the private `resumes` bucket and are opened by signed-in requests. Check the live setting with `database/database-check-storage.sql`.

## Run it locally

```bash
git clone https://github.com/nkepe/Nia-Platform.git
cd Nia-Platform
python3 -m http.server 5500
```

Open `http://localhost:5500`. The gateway only accepts the addresses listed in `worker/worker-gateway.js`. To look around without an account or a database, open `/demo/demo.html`.

## Owner

Built by David Kasimilu Nkepe. © David Kasimilu Nkepe. All rights reserved.
