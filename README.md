# My Solar Desk — Free Solar Sales Online Portal

A responsive, ready-to-deploy solar sales web app built for 10+ salespeople. **No paid CRM subscription is required** when operating within Firebase Spark plan quotas.

## What is included

- Public sales homepage for solar EPC and installation teams, with no-registration demo access and a separate team sign-in. Optional sales email, WhatsApp and 20-minute booking links appear on the homepage and demo when configured.
- Public pricing page with Free, Starter, Business and Growth plans, monthly and annual rates, plan limits and onboarding details. The 14-day assisted trial and first 10 paid pilots have no onboarding fee. These are recommendations to validate, not competitor benchmarks; applicable GST is additional.
- The sample workspace uses a clearly fictional company name and illustrative quotation figures with an 8.9% GST default. Verify applicable GST treatment and subsidy settings before issuing quotations. No customer testimonials are invented.
- Owner/manager overview with sales pipeline, due follow-ups, deal value, and salesperson performance.
- Salespeople can see **only leads and records assigned to them**, enforced by Cloud Firestore Security Rules (not merely by hiding buttons).
- Lead entry: customer/mobile/city, category, solar capacity in kWp, monthly EB bill, source, pipeline stage, due follow-up and notes.
- Solar lead pipeline: New, Contacted, Followup Scheduled, Followup Completed, Site Survey Scheduled, Site Survey Completed, Quotation Draft, Quotation Sent, Negotiation, Followup Negotiation, LoanProcess InProgress, LoanProcess Completed, Won, Lost and Junk. Existing stage names are normalized as records load.
- Mobile-ready site-survey records for roof area, shading, DISCOM connection, technician notes and photo URLs.
- Read-only audit history for leads, quotations, follow-ups, collections, invoices, credit notes, payment receipts, reminders, milestones, invoice settings and installations: normal record creation records saved fields, and each changed field is retained with its previous and updated value, actor and timestamp. Bank account and IFSC setting changes are audited without copying the sensitive values into history. Bulk-imported leads receive one "Record imported" event to keep writes bounded; subsequent edits use normal field-level history. Open a record's Edit/Update details to view its timeline and append comments; history entries cannot be edited or deleted and follow Firestore record permissions.
- Follow-up schedule, notes, completed/pending status, overdue flags.
- Solar kits are reusable materials-only templates; they do not store capacity pricing. **Solar Packages & Pricing is the active source for new customer selling prices by capacity and configuration**, including kit category, system, structure/scope, BOM, GST treatment and effective dates. A package price must be positive, and quotations require an exact package match. Existing customer price-book records are read only as a transition fallback when no matching direct package exists; creating a direct package for that configuration replaces the fallback in quotation selection. Business Owners can duplicate a package to create a new effective-dated price version; active package pricing is immutable. Authorized Business Owner price overrides on a quotation require a reason and are captured in its configuration snapshot. New quotations use the reference PDF's 30-day validity, payment schedule, customer scope, exclusions and warranty terms by default; these remain editable per quote. Business Owners can upload a PNG, JPEG or WebP logo on the Quotations page; it is saved to that tenant's workspace and included on printed proposals. Subsidy and tax treatment must be checked against current scheme and statutory rules before issuing.
- Configured quotations let the user select a lead and a Solar Package; the system capacity, category, supply scope / mounting structure, BOM, materials, customer price and GST load from that package. Payment milestone templates and optional upgrades can also be selected. The quotation stores a snapshot of the package, price, BOM, tax and any authorized override so later package revisions do not rewrite an existing proposal.
- Quotations follow Draft, Pending Approval, Approved, Sent, Under Negotiation, Revision Requested, Revised, Accepted, Rejected, Expired, Cancelled and Converted to Project. Restricted price overrides require a reason and Business Owner approval before sharing. Acceptance marks the lead Won and starts a separate Advance Pending sales order; the project is created once verified booking advances meet the quote's required deposit. Revisions create a new draft version and retain the superseded quote and status history.
- Material Master selling rates can be recorded per panel kWp, inverter kWh, mounting-structure north/south height pair, cable metre, or earthing node. Each inverter record uses its exact configured kWh capacity and rate per kWh; min/max quantity tiers do not apply to inverter-capacity pricing. BOM quantities apply those rates during automatic package pricing; legacy records without an explicit basis retain per-item pricing.
- Business Owners can open **Quotation Setup** without starting a quote. Its six sections cover Material Master, System Configuration, Mounting Structures, BOM Templates, Solar Packages & Pricing, and Commercial Settings. Package price methods include BOM selling prices, cost-plus markup, target gross margin, a fixed price, and a per-kW rate with an explicit capacity basis. Package records become immutable after activation; duplicate them to create a revised price.
- Eleven-step project checklist from material procurement and dispatch through DISCOM inspection, net-meter installation, commissioning, subsidy disbursement and handover. Dispatch and final collections are confirmed only after their corresponding project stages are complete.
- New projects receive tenant-scoped sequential IDs (`P-001`, `P-002`, …); existing project IDs remain unchanged to preserve their linked records. Sequence allocation is transactional in live Firestore.
- Technical Installation adds an eight-section field workflow to Projects: site verification, BOM-bound panel serial registration, equipment checks, quality and safety checklist, electrical test capture, installation photos, customer acknowledgement/signature, and supervisor review. Records are tenant- and project-scoped; authorized project managers and the assigned technician can edit drafts, submitted records are read-only until manager review, and approval writes the project technical sign-off. Live photos and signatures use private Firebase Storage paths governed by `storage.rules`; configure a Storage bucket before using live evidence uploads. Camera QR scanning depends on browser support; manual serial entry remains available.
- PM Surya Ghar application tracker with status/date tracking and dashboard alerts for applications open over 45 days.
- Customer loan status tracking from application through sanction and disbursement.
- Shared inventory catalog with low-stock thresholds and stock receipt/issue movements linked to projects. Firebase stock movements use a transaction to prevent issuing more than available stock.
- Invoice and payment management for approved quotations and projects: draft proforma, tax and stage-payment documents; configurable financial-year numbering; GST/non-GST totals with CGST/SGST or IGST; partial payments; manager-confirmed receipts; credit notes; project payment milestones; outstanding/overdue balances; and finance CSV/PDF-print views. Issued invoices and confirmed payments are immutable, and Firestore rules enforce tenant access and invoice-sequence transactions. Verify statutory invoice fields and tax treatment with your accountant before issuing.
- After-sales AMC renewals and service-ticket tracking for inverter, panel, wiring and net-meter issues.
 - Completing a project automatically creates one linked Active AMC, with duplicate protection on repeated saves.
- Sales-source, pipeline-conversion and collections reports with CSV export.
- Dashboard indicators for due follow-ups, stuck subsidy applications, AMC renewals, surveys and open service tickets.
- Separate Sales Team and Project Team directories. Business Owners manage both; Sales Managers manage Sales Executives; Project Managers manage Project Executives. Team managers can add or deactivate members only in their own team.
- Google sign-in through Firebase Authentication, alongside email/password sign-in; top-right account button opens the user's profile.
- Business Owners can manage company name, contact details, GSTIN, authorized signatory, and default quotation scope/inclusions and terms from **My & Company Profile**. These defaults are copied into new quotations; managers and staff can view the settings but cannot change them.
- CSV export and bulk lead import. From the Leads page, download the Excel-compatible CSV template, fill it in Excel, upload it, edit and validate the paginated preview, then confirm before saving. Firebase imports support up to 20,000 leads per file, write in resumable chunks, and create one audit event per imported lead. Each imported lead is assigned to the signed-in user. Demo mode is limited to 500 leads per file because its data is stored in browser storage.
- Collection tables show 50 records per page, and the import preview shows 100 rows per page. Firebase records are fetched in cursor-based batches without the previous 1,000-record collection cap. The current client loads all matching records into memory at sign-in; larger workspaces should plan for increased startup time and read usage.
- Mobile-friendly portal.
- Local sample-data demo when Firebase settings are missing.

**Integrations and backend limitations:** invoice email/WhatsApp actions open prefilled messages for manual sending; reminders are manual and no scheduler is configured. Lender disbursements can be recorded against existing loan records, but lender integrations are not configured. General supporting documents accept a URL/reference; private file upload is currently scoped to Technical Installation evidence only. Quotation pricing, cost calculations, approvals and validations still execute in the browser because this repository has no trusted API or Cloud Functions. Purchase costs therefore are not protected from technically capable users by UI hiding alone, and client-side approval/pricing results are not authoritative. Firestore rules enforce tenant/role access, sequence-backed invoice issuance, and issued-record immutability, but do not independently recalculate taxes, enforce payment idempotency, or provide server-side accounting validation. Do not use the quotation cost/margin workflow for production until trusted server-side calculation, authorization and confidential-cost isolation are deployed. Reports export as CSV (Excel-compatible); invoice and report PDFs use the browser print dialog. Verify statutory invoice fields and tax treatment with your accountant before issuing.

## Test the demo now

For a customer demo, open `http://localhost:8000/?demo=1` locally or add `?demo=1` to the deployed portal URL. This always uses sample data and skips Firebase sign-in, even when live Firebase is configured. Changes are saved in a separate browser-only demo workspace; use **Reset demo** in the banner to restore the sample data. Use the exit-style icon at the bottom-left to cycle through company roles. Do **not** enter real customers' personal information in demo mode.

The demo also includes active 3 kW and 5 kW on-grid BOM templates for DCR and NDCR panels, linked to Inventory products, alongside material records and package configurations from the supplied DCR-600 and NDCR-640 price lists. Its material catalog follows the supplied EVVO equipment list, including EVVO/EVVO Max, SWIFT Europa, Polycab/Siechem and Gravin makes; the source-specific 600 Wp panel and inverter capacity variants are retained where needed by the supplied price lists. BOS BOM cable lengths and accessory quantities follow the supplied “Materials considered” list: 70 m single-phase AC cable, 40 m three-phase AC cable, 50 m DC cable, 80 m earth cable, three earth bits/kits, one 1 m lightning arrester without mast and one accessory lot. Standard and high-raised structures are set to North/South heights of 4/2.5 ft and 8.5/7 ft respectively. Package records use the source-list amounts before GST; the kit-only and complete-project GST profiles follow the stated 96%/4% and 70%/30% allocations. Inventory demo products use varied synthetic unit rates, with quantity-based per-kW slabs for solar panels and mounting structures; these are illustrative, not supplier quotes or approved customer prices. The PDFs do not itemize component unit prices, so Material Master uses illustrative synthetic demo selling rates for automatic BOM pricing; these are not supplier quotes or approved customer prices. Budgetary, Standard and Premium options are comparison-only test copies because the PDFs do not specify tier-specific prices or materials. Where a list has no exact 5 or 10 kW row, the demo uses the listed 4.8/5.4 kW or 9/10.2 kW variant instead of inventing a row. The off-grid test cases are mapped from the supplied hybrid-system lists; verify inverter compatibility and tax treatment before customer quoting. These records are browser-only demo data and are not added to Firebase workspaces.

## Publish as an ONLINE portal at a free URL

1. Go to https://console.firebase.google.com and create a project. Keep it on the **Spark (no-cost)** plan.
2. Register a **Web app** in Project settings. Copy the configuration (apiKey, authDomain, projectId, appId) to `public/config.js`, removing the comment markers.
3. In Firebase Console → **Authentication → Sign-in method**, enable **Google** and/or **Email/Password**. Add your production hostname under **Authentication → Settings → Authorized domains**.
4. In Firebase Console → **Firestore Database**, create a database using **Standard edition**. Choose the database region appropriate for your customers and budget. Do not enable public access. Create/configure a Firebase Storage bucket for private Technical Installation photos and signatures; review any applicable Cloud Storage plan and billing requirements.
5. Create the owner account in Firebase Authentication and copy the owner's **UID**. Before deploying the new rules, create collection `users`, document ID **the exact owner Authentication UID**, with these fields:
   - `name` (string): `Admin`
   - `email` (string): `owner@yourcompany.com` (owner login email)
   - `role` (string): `business_owner`
   - `active` (boolean): `true`
   **Never create user profiles as public documents or enable open write/read rules.** This initial admin profile is created directly in Firebase Console because client-side rules intentionally prohibit self-promoting to admin.
6. Set your company name in `public/config.js` using `window.SOLARCRM_COMPANY_NAME`. The public homepage is the default entry point; team members use **Log in**, and prospects can open **Try live demo** without registering. The pricing page presents Free (₹0), Starter (₹999/month; ₹9,990/year), Business (₹2,499/month; ₹24,990/year), and Growth (₹4,999/month; ₹49,990/year), with the plan-specific role allocations listed below. The 14-day assisted trial and first 10 paid pilots have no onboarding fee. These are prices to validate, not market benchmarks; applicable GST is additional. Optional sales links can be set in `public/config.js`:
   - `window.SOLARCRM_SALES_EMAIL`: email address for sales enquiries.
   - `window.SOLARCRM_WHATSAPP_NUMBER`: WhatsApp number with country code (digits only, for example `919876543210`).
   - `window.SOLARCRM_SALES_PHONE`: phone number for subscription calls (digits only, including country code).
   - `window.SOLARCRM_DEMO_BOOKING_URL`: HTTPS link to your booking calendar.

   Leave a link blank until you have a real destination. No customer testimonials are invented. The sample company and customer data are fictional; sample GST and subsidy figures are illustrative, so confirm product-specific tax treatment and current eligibility before sharing a quote.
7. Migrate the current single-company database before deploying the tenant rules. Back up Firestore first. The migration utility assumes all existing top-level CRM data belongs to this one company; do not use it to merge existing multi-company data. Install its dependency, authenticate Google Cloud Application Default Credentials for the Firebase project, then run a dry run and review the counts:

   ```bash
   npm install
   gcloud auth application-default login
   gcloud config set project YOUR-PROJECT-ID
   npm run migrate:tenant-data -- --tenant-id your-company --company-name "Your Company" --plan business
   ```

   Once the dry run is correct, apply it:

   ```bash
   npm run migrate:tenant-data -- --tenant-id your-company --company-name "Your Company" --plan business --apply
   ```

   The tenant ID becomes the `workspaces/{tenantId}` document ID. The migration adds tenant IDs to tenant user profiles and CRM records, initializes the workspace's active-user and active-role counts, tags history entries, copies inventory products to the shared quotation catalog, removes legacy seat-change user IDs from workspace metadata, and detaches any `super_admin` profile from the company and its seat count. It stops if it finds documents already assigned to a different tenant. This is a one-company legacy migration; do not run it again after creating additional workspaces.
   You may use a local service-account JSON file instead of Application Default Credentials with `--service-account C:\secure\path\service-account.json`. Keep that file outside the repository and never commit it.
   After migration, create a separate Firebase Authentication account for the global Super Admin. Create its `users/{uid}` profile with `name`, `email`, `role: "super_admin"`, and `active: true`; do not set `tenantId`. Create this profile only through Firebase Console or a trusted Admin SDK process. Tenant admins cannot assign this role, and the global Super Admin is not counted against any company's user seats. Super Admins can read and manage company metadata and can select a company workspace to access its users and CRM data. Treat this role as fully privileged across every tenant.
8. Install or use Firebase CLI, select the same project with `firebase use --add`, and deploy the rules and site:

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only hosting,firestore,storage
   ```

   **Do not deploy the new Firestore rules until migration has completed.** The rules deny access to documents without a matching tenant ID and workspace.
9. Open `https://YOUR-PROJECT-ID.web.app` and sign in as the Super Admin. Use the company selector to access a company's dashboard, leads, team, reports, and other CRM records. The **Subscription** page can update each company's plan, suspend/reactivate workspaces, and create an empty workspace. To onboard a company, first create its owner's Firebase Authentication account, then enter the exact UID and account details in the form. The workspace, metadata directory entry, and tenant Business Owner profile are created together; CRM data is not copied. The app does not verify payment, so use plan controls only for administrator-managed subscriptions.
10. To onboard team members: create each login in Firebase Authentication and copy its UID. A Business Owner adds Sales Managers (`sales_manager`) or Sales Executives (`sales_executive`) under **Sales Team**, and Project Managers (`project_manager`) or Project Executives (`project_executive`) under **Project Team**. Sales Managers can add/deactivate Sales Executives; Project Managers can add/deactivate Project Executives. Enter the matching UID, name, email, role, and active status. The selected plan's role allocations are enforced by the app and Firestore rules. Downgrades deactivate users beyond each role allocation; upgrading reactivates accounts disabled by a previous plan downgrade as role slots become available. Don't enable public account registration.
11. In Firebase Console check Authentication authorized domains for the hosted domain, and monitor usage under Firebase usage & billing.

**Important:** Register the domain in Firebase Authentication if needed. Do not publish customer data until you have verified staff access using separate test accounts and reviewed the Firestore rules in the Firebase Rules Playground or emulator.

## Roles and privacy

| Role | CRM record access | Team access |
|---|---|---|
| Super Admin (`super_admin`) | All companies' CRM and user data, one selected workspace at a time | Manage all workspace plans/status, teams, records, and onboarding |
| Business Owner (`business_owner`) | All records in their own tenant | Manage Sales and Project teams |
| Sales Manager (`sales_manager`) | All records | Manage Sales Executives |
| Project Manager (`project_manager`) | All records | Manage Project Executives |
| Sales Executive (`sales_executive`) | Assigned records only | No team management |
| Project Executive (`project_executive`) | Assigned records only | No team management |

| Plan | Active role allocation | Included CRM features |
|---|---:|---|
| Free | 1 Business Owner | Basic CRM, leads and up to 5 quotes per month |
| Starter | 1 Business Owner, 1 Sales Manager, 1 Project Manager | Leads, basic follow-ups and quotations; shared product catalog |
| Business | 1 Business Owner, 2 Sales Executives, 2 Project Executives | Starter plus projects, collections, subsidy tracking and basic reports |
| Growth | Unlimited users | Business plus inventory, after-sales, AMC and service features |

Every tenant user and CRM record is bound to one tenant workspace. A global Super Admin profile has no `tenantId`; Firestore rules grant it access across all workspaces, tenant users, and CRM collections. The app requires the Super Admin to select a workspace and scopes CRM operations to that company, while allowing every plan feature regardless of the company's tier. Tenant user queries and record rules enforce workspace isolation, plan feature access, role permissions, and transaction-safe active-role counters. The Super Admin can manage company subscription tiers; no payment integration verifies subscriptions. The product catalog is separate from inventory so paid and free tiers can quote products according to their enabled modules.

The security rules only allow Sales Executives and Project Executives to access records with `assignedTo == request.auth.uid`. Business Owners and both manager roles can read all records in their own tenant. User-profile rules enforce that Sales Managers can only manage Sales Executive profiles and Project Managers can only manage Project Executive profiles. Legacy profile IDs (`admin`, `manager`, and `sales`) continue to authorize existing profiles during migration; newly created or edited profiles use the canonical IDs above. When a manager reassigns a lead in the portal, the app also updates linked quotation, installation, follow-up, and payment records. This sequence is **not atomic**. For important handovers, verify child record access after reassignment; high-volume deployment should move reassignment to a transaction or trusted server.

The supplied `firestore.rules` allow signed-in users to read their own profile, restrict tenant user-profile reads and changes by team role, enforce tenant and plan boundaries, and scope member CRM record access to assigned records. Global Super Admins can read and manage all company workspaces, tenant user profiles, and CRM collections; this role must only be granted to a trusted administrator. Regular company users remain restricted to their tenant and role. Workspace documents contain tenant operational metadata; seat-change user IDs are stored in a tenant-only internal document. The `tenantDirectory` contains approved company metadata used by global subscription management. A rules file in this repository does not change Firebase Console rules until it is deployed. Complete the documented data migration before deploying these rules; do not replace them with public read/write access.

Run the Firestore security-rule tests locally with Java 21+ and Firebase CLI:

```bash
firebase emulators:exec --only firestore --project demo-solardesk "npm run test:rules"
```

**Security caveat:** Client-side and Firestore validation are starter-level. The Super Admin can access every tenant, so provision that role only to trusted administrators, use strong credentials, and enable multi-factor authentication where available. Before production use with sensitive customer records, add schema validation, access audits, dependable backups, and rate limiting. Restrict sign-in to provisioned accounts; Firebase Authentication itself is not a complete CRM user lifecycle management interface.

## Free-plan conditions

Firebase Spark provides free Firebase Hosting, standard Email/Password Authentication and Cloud Firestore within quotas. As of Oct 2026, standard Cloud Firestore free quota includes **50,000 reads/day, 20,000 writes/day and 1 GiB storage**. Quotas and terms may change. A 20,000-lead import creates at least 40,000 writes because each lead and its audit event are separate documents; therefore, a full import requires sufficient remaining quota across multiple quota periods or a billing-enabled Firebase plan. Imports stopped by a quota or network error can be resumed from the still-open import preview; keep that browser tab open while resuming. When Spark quota is exceeded, Firebase may temporarily disable that product until quotas reset or the project is upgraded; it is not unlimited. Some services (for example Cloud Storage image uploads) may require paid billing. This starter stores text data only.

Official docs: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans | https://firebase.google.com/docs/hosting/quickstart | https://firebase.google.com/docs/firestore/pricing | https://firebase.google.com/docs/firestore/solutions/role-based-access

## Folder layout

```
solar-crm-portal/
├── public/
│   ├── index.html       App layout
│   ├── styles.css       Responsive styling
│   ├── landing.css      Public sales homepage styling
│   ├── app.js           CRM logic, demo + Firebase
│   └── config.js        Add Firebase config and set the company name
├── firestore.rules     Security rules (required)
├── firebase.json       Deployment settings
└── README.md           This guide
```

License: You may customize this starter for your friend's company. No third-party CRM subscription is necessary.
