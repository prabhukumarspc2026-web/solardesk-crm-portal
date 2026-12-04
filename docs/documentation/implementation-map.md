# Documentation Module Implementation Map

This map records the repository surfaces to reuse when implementing the documentation lifecycle specifications. It follows the shared architecture in `00-implementation-guide.md` and avoids introducing a replacement CRM application.

## Application shape

- Static hosting: Firebase Hosting serves files from `public/`.
- Framework: framework-free HTML, CSS and JavaScript. The main workspace implementation is `public/app.js`; shared public navigation is `public/public-nav.js`.
- Entry page: `public/index.html`.
- Firebase browser SDK: dynamically imported in `public/app.js`.
- Demo mode: browser-only synthetic data in `public/app.js` and `public/demo-solar-data.js`.
- Package scripts: `package.json` provides migration and Node test commands.

## Authentication and tenant resolution

- Firebase Authentication provides sign-in.
- User profile: `users/{uid}`.
- Workspace: `workspaces/{tenantId}`.
- Workspace directory: `tenantDirectory/{tenantId}`.
- The authenticated profile's `tenantId` is the tenant source for normal users.
- Super admins select a workspace and operate against `db.workspace.id`.
- Demo mode uses `db.workspace.id` without a live tenant.
- Existing roles are `business_owner`, `sales_manager`, `sales_executive`, `project_manager`, `project_executive`, plus `super_admin`.
- Legacy role aliases (`admin`, `manager`, `sales`) are normalized in application code and Firestore rules.

Tenant derivation must remain server/context-derived. Callers must never provide or override `tenantId` for tenant-owned records.

## Firestore and persistence

- Records are tenant-scoped top-level collections.
- The existing generic `writeRecord` helper merges or writes `tenantId` from the active workspace.
- Firestore reads are tenant-filtered in `fetchRecords`.
- Collection access and plan access are enforced by `firestore.rules`.
- Firestore emulator rule tests are in `tests/firestore-rules.test.mjs`.
- UTC timestamps are produced with ISO strings by `stamp()`. Tenant-local date fields are stored as date strings and displayed in the UI.
- Existing mutable records use application/history patterns; documentation modules must add optimistic concurrency or equivalent version checks.

## Existing canonical entities

Reuse these entities rather than creating documentation-specific customer or project duplicates:

| Canonical entity | Existing collection / surface |
|---|---|
| Customer / lead | `leads` |
| Sales assignment | `leads.assignedTo` and team user profiles |
| Project | `installations` |
| Project checklist | Existing milestone fields in `installations` |
| Quotation | `quotations` |
| Invoice and payment | `invoices`, `paymentReceipts`, `paymentMilestones`, `payments` |
| Equipment and inventory | `inventory`, `catalog`, `materialMaster` |
| Subsidy application | `subsidies` |
| Survey | `surveys` |
| Audit history | `history` |
| Tenant subscription / feature gate | `workspaces`, `tenantDirectory`, `PLAN_LIMITS` |

The project record is canonical for documentation checklists, portal tracking, subsidy tracking and handover. Link proposed documentation records through `tenantId`, `projectId` / `leadId`, and assigned actor IDs.

## Authorization and UI

- Main navigation is hardcoded in `public/index.html`.
- Page metadata and feature routing are in `public/app.js`.
- Add documentation navigation and the project Documentation tab in the existing workspace shell rather than creating a separate application.
- Reuse existing table, modal, form, toast, empty-state and history patterns in `public/app.js`.
- Server-side enforcement must be added to `firestore.rules`; UI hiding is not authorization.
- Existing elevated roles are business owner, sales manager and project manager. Documentation executive is not yet an existing role and must be represented by a mapped existing role or added through an explicit role-change design.

## Storage

Technical Installation now stores its photos and customer signatures in tenant/project-scoped Firebase Storage paths, with access rules in `storage.rules`. This upload path is limited to technical installation evidence; general supporting document fields still store URLs/references only, and the documentation module does not yet have a general private-document upload workflow.

Before implementing general document uploads for Specs 03-05:

- Add a private-storage provider and signed-download flow outside public Firestore URLs.
- Add malware scanning and MIME/content validation.
- Define tenant-scoped object paths.
- Prevent sensitive file metadata and public URLs from being exposed by demo or normal data rendering.
- Documented records must remain in Firestore while actual objects remain in private storage.

Do not claim file upload, verification or generation support until these controls exist.

## Existing related records and collections

Reusable quotation/commercial collections include:

- `kitCategories`
- `materialCategories`
- `materialMaster`
- `systemConfigurations`
- `structureConfigurations`
- `bomTemplates`
- `customerPriceBooks`
- `solarPackages`
- `gstProfiles`
- `subsidyConfigurations`
- `optionalUpgrades`
- `paymentTemplates`
- `quotationTemplates`

Existing CRM collections include:

- `leads`
- `followups`
- `surveys`
- `quotations`
- `salesOrders`
- `installations`
- `payments`
- `invoices`
- `creditNotes`
- `paymentMilestones`
- `paymentReceipts`
- `paymentReminders`
- `subsidies`
- `loans`
- `inventory`
- `stockMovements`
- `amcs`
- `serviceTickets`
- `history`

Migration support is implemented by `scripts/migrate-tenant-data.mjs`. Documentation collections must be included in future migration and backup planning when introduced.

## Proposed documentation records

The shared guide proposes these logical entities:

- `DocumentType`
- `WorkflowTemplate`
- `WorkflowRule`
- `ProjectChecklist`
- `ChecklistItem`
- `DocumentVersion`
- `DocumentReview`
- `UploadGrant`
- `DocumentTemplateVersion`
- `PortalApplication`
- `PortalStatusEvent`
- `SubsidyClaim`
- `SubsidyReceipt`
- `DocumentationTask`
- `NotificationOutbox`
- `ExportJob`
- `AuditEvent`

Each Firestore adaptation must use an existing codebase-compatible collection name and include `tenantId`, `id`/document ID, `createdAt`, `updatedAt`, actor fields where applicable, and stable status codes with display labels.

## Rollout and feature flags

No documentation feature flag exists yet. Add a tenant-scoped flag, initialized with a disabled default, before enabling documentation UI or writes.

Plan integration must remain explicit. The guide's documentation scope is separate from commercial project status and must not alter quotation, payment or project creation behavior.

## Implemented module boundary

No documentation module was implemented in this change. This repository currently lacks the target-module specification attachment needed to safely implement one module. The next implementation must begin with a single module and include:

- Its logical collection/data contract.
- Tenant-scoped Firestore reads and writes.
- Rule authorization coverage.
- Demo fixtures.
- UI integration.
- Focused tests.
- Migration/release notes if the module creates persistent records.
