import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  financialYearStart,
  getInvoiceStatus,
  paymentAmountReceived,
  paymentMilestonesForInvoice
} from './finance.js';
import { calculateSolarQuoteTotals, createDefaultSolarKits, normalizeSolarKitMaterials, referenceSolarKitMaterials, solarKitQuantityLabel } from './solar-kits.js';
import {
  buildConfiguredBom,
  buildInventoryBom,
  calculateConfiguredSubsidy,
  calculateConfiguredTax,
  calculateQuotationPricing,
  createDefaultQuotationConfigurations,
  defaultMaterialPricingBasis,
  effectiveGstRate,
  resolveCustomerPrice,
  resolveMaterialQuotationUnitPrice,
  resolveMaterialUnitPrice,
  resolveSolarPackagePrice,
  validateBomQuantity,
  validateMilestones
} from './quotation-config.js';
import { formatProjectId, nextProjectSequence } from './project-sequence.js';
import {
  QUOTATION_STATUSES,
  associateUnlinkedBookingAdvances,
  bookingAdvanceOrderForLead,
  bookingAdvanceVerified,
  canCollectProjectPayment,
  canTransitionQuotation,
  normalizeQuotationStatus,
  quotationTransitions,
  requiredBookingAdvance,
  verifiedBookingAdvance
} from './quotation-workflow.js';
import { createDemoInventoryProducts, createDemoSolarData } from './demo-solar-data.js';
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_SENSITIVITY,
  DOCUMENT_SOURCES,
  RULE_ASSIGNED_ROLES,
  RULE_OPERATORS,
  RULE_REQUIREMENTS,
  RULE_STAGES,
  WORKFLOW_LIFECYCLES,
  evaluateRuleCondition,
  resolveWorkflowTemplate,
  validateDocumentType,
  validateWorkflowRule,
  validateWorkflowTemplate
} from './documentation-workflows.js';
import {
  calculateChecklistReadiness,
  reconcileChecklistItems,
  resolveProjectChecklist,
  transitionChecklistItem
} from './project-documentation.js';
import {
  DEFAULT_ALLOWED_MIME_TYPES,
  applyScanResult,
  createExpiringDownload,
  finalizeDocumentVersion,
  initiateDocumentUpload,
  reviewDocumentVersion,
  sha256Hex,
  validateActualFileSignature
} from './file-storage-verification.js';
import {
  createUploadGrant,
  createUploadGrantEvent,
  consumeUpload,
  finalizeCustomerConsent,
  exchangeUploadGrant,
  verifyGrantOtp
} from './customer-upload.js';
import {
  GENERATABLE_DOCUMENT_CODES,
  createGenerationJob,
  renderDocumentTemplate,
  validateDocumentTemplate
} from './document-generation.js';
import {
  PORTAL_APPLICATION_KINDS,
  PORTAL_STATUSES,
  createPortalStatusEvent,
  portalApplicability,
  portalReadinessWarnings,
  validatePortalApplication
} from './portal-tracking.js';
import {
  SUBSIDY_CLAIM_STATUSES,
  SUBSIDY_ELIGIBILITY,
  deriveSubsidyStatus,
  reverseSubsidyReceipt,
  summarizeSubsidyClaim,
  validateSubsidyClaim,
  validateSubsidyReceipt
} from './subsidy-tracking.js';
import {
  buildReminderOutbox,
  deriveDocumentationMetrics,
  deriveDocumentationTasks,
  serializeDocumentationCsv,
  updateDocumentationTask
} from './documentation-queue.js';
import {
  TECHNICAL_CHECKS,
  TECHNICAL_EQUIPMENT,
  TECHNICAL_PHOTOS,
  TECHNICAL_STEPS,
  createTechnicalInstallation,
  reviewTechnicalInstallation,
  submitTechnicalInstallation,
  validateTechnicalStep
} from './installation-technical.js';

/* SolarDesk CRM — functional browser demo and Firebase-powered multi-user portal. */
(()=>{
'use strict';
const $=s=>document.querySelector(s); const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:0});
const num=n=>Number(n||0); const today=()=>new Date().toLocaleDateString('en-CA');
const dateLabel=d=>d?new Date(d+'T12:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'}):'—';
const stamp=()=>new Date().toISOString(); const fmtKw=v=>num(v).toLocaleString('en-IN',{maximumFractionDigits:1})+' kWp';
const STAGES=['New','Contacted','Followup Scheduled','Followup Completed','Site Survey Scheduled','Site Survey Completed','Quotation Draft','Quotation Sent','Negotiation','Followup Negotiation','LoanProcess InProgress','LoanProcess Completed','Won','Lost','Junk'];
const QUOTESTATUS=QUOTATION_STATUSES;
const DEFAULT_GST_RATE=8.9;
const DEFAULT_QUOTATION_TERMS=Object.freeze({
 termsAndConditions:'This quotation is valid for up to 30 days only. Installation work will take 1 to 21 days and may change depending on site fitting conditions. Materials will be delivered to the client site; risk of loss transfers to the customer upon delivery. One year of free service support begins on completion of installation.',
 paymentTerms:'30% with accepted purchase order; 50% before dispatch against approved material readiness; 20% after testing, commissioning and final handover.',
 customerScope:'Client to provide adequate roof structural capacity; safe site access, unloading and storage; site readiness and stable Wi-Fi/LAN; routine panel washing; EB application, import/export metering, statutory charges and permissions; and site power and water.',
 exclusions:'Major roof reinforcement or waterproofing, HT transformer/VCB, sanctioned-load upgrades, unusual cable distances, special lifting, additional civil works, batteries and recurring O&M.',
 warranty:'12-month installation workmanship warranty proposed.'
});
const INSTALLSTATUS=['Material Procurement','Material Dispatch','Structure Installation','Module Installation','Inverter & Wiring','Testing & Commissioning','DISCOM Inspection','Net Meter Installation','Commissioning','Subsidy Disbursement','Handover'];
const FOLLOWUP_STAGES=['Scheduled','InProgress','Completed'];
const SURVEY_STAGES=['Scheduled','InProgress','Completed'];
const SUBSIDY_STAGES=['Registration','Documents Submitted','Under Review','Approved','Disbursed','On Hold','Rejected'];
const LOAN_STAGES=['Application','Submitted','Under Review','Sanctioned','Disbursed','Rejected'];
const TICKET_STATUSES=['Open','In Progress','Waiting for Customer','Resolved','Closed'];
const SOURCES=['Website','Google Ads','Instagram','Facebook','WhatsApp','Referral','Walk-in','Cold Call','Other'];
const QUOTATION_CONFIG_MODULES=[
 {collection:'kitCategories',title:'Solar Kit Categories',columns:['name','description','status'],fields:[['name','Category name','text',true],['description','Description','textarea'],['displayOrder','Display order','number'],['status','Status','status']]},
 {collection:'materialCategories',title:'Material Categories',columns:['name','status'],fields:[['name','Category name','text',true],['status','Status','status']]},
 {collection:'materialMaster',title:'Material Master',columns:['materialCode','description','materialCategory','capacityKwp','capacityKwh','northHeight','southHeight','make','uom','quotationUnitPrice','customerUnitPrice','status'],fields:[['materialCode','Material code','text',true],['materialCategory','Material category','materialCategory',true],['productCategory','Product category','productCategory',true],['description','Customer-facing description','textarea',true],['make','Make / brand','text'],['model','Model','text'],['capacity','Capacity / specification','text'],['capacityKwp','Panel capacity per item (kWp)','number'],['capacityKwh','Inverter capacity per item (kWh)','number'],['northHeight','North-side height','number'],['southHeight','South-side height','number'],['heightUnit','Height unit (ft or m)','text'],['specification','Specification','textarea'],['uom','Unit of measure','text'],['quotationUnitPrice','New generator unit selling price (₹)','number'],['panelClassification','Panel classification','panelClassification'],['systemCompatibility','System compatibility','systemCompatibility'],['productWarranty','Product warranty','text'],['performanceWarranty','Performance warranty','text'],['pricingBasis','Legacy package price basis','materialPricingBasis'],['customerUnitPrice','Legacy selling rate (₹)','number'],['purchaseCost','Purchase cost (internal, ₹)','number'],['customerPriceSlabs','Legacy quantity price slabs','priceSlabs'],['displayInQuotation','Display in quotation','boolean'],['status','Status','status']]},
 {collection:'systemConfigurations',title:'System Capacities',columns:['name','systemType','panelClassification','actualSolarCapacityKw','phase','status'],fields:[['name','Configuration name','text',true],['systemType','System type','systemType',true],['panelClassification','Panel classification','panelClassification',true],['nominalCapacityKw','Nominal inverter capacity (kW)','number',true],['panelWattageWp','Panel wattage (Wp)','number',true],['panelQuantity','Panel quantity','number',true],['actualSolarCapacityKw','Actual solar capacity (kWp)','computed'],['inverterCapacityKw','Inverter capacity (kW)','number',true],['inverterQuantity','Inverter quantity','number',true],['phase','Phase','phase',true],['batteryVoltage','Battery voltage','number'],['batteryCapacityAh','Battery capacity (Ah)','number'],['batteryQuantity','Battery quantity','number'],['batteryStorageCapacityKwh','Battery storage capacity (kWh)','number'],['status','Status','status']]},
 {collection:'structureConfigurations',title:'Mounting Structure & Supply Scope',columns:['name','supplyScope','northHeight','southHeight','heightUnit','structureMaterial','installationIncluded','civilWorkIncluded','status'],fields:[['name','Structure / scope name','text',true],['description','Description','textarea'],['supplyScope','Supply scope','supplyScope',true],['northHeight','North-side height','number'],['southHeight','South-side height','number'],['heightUnit','Height unit','text'],['structureMaterial','Structure material','text'],['installationIncluded','Installation and commissioning included','boolean'],['civilWorkIncluded','Civil work included','boolean'],['additionalSpecifications','Additional specifications','textarea'],['customerScope','Customer scope','textarea'],['companyScope','Company scope','textarea'],['status','Status','status']]},
 {collection:'bomTemplates',title:'BOM Templates',columns:['name','status'],fields:[['name','Template name','text',true],['items','Inventory products','json',true],['status','Status','status']]},
 {collection:'customerPriceBooks',title:'Customer Price Book',columns:['name','kitCategoryId','systemType','pricingMethod','customerSellingPrice','status'],fields:[['name','Price configuration name','text',true],['kitCategoryId','Kit category','kitCategoryId',true],['systemConfigurationId','System configuration','systemConfigurationId',true],['systemType','System type','systemType',true],['panelClassification','Panel classification','panelClassification'],['phase','Phase','phase',true],['batteryConfiguration','Battery configuration','text'],['structureConfigurationId','Structure configuration','structureConfigurationId'],['supplyScope','Supply scope','supplyScope',true],['pricingMethod','Pricing method','pricingMethod',true],['customerSellingPrice','Fixed customer selling price','number'],['pricePerKw','Customer price per kWp','number'],['capacitySlabs','Capacity slabs (JSON)','json'],['gstProfileId','GST profile','gstProfileId',true],['gstInclusion','GST inclusion','gstInclusion',true],['effectiveFrom','Effective from','date'],['effectiveTo','Effective to','date'],['status','Status','status']]},
 {collection:'solarPackages',title:'Solar Packages & Pricing',columns:['name','systemType','nominalCapacityKw','actualSolarCapacityKw','panelClassification','structureName','pricingMethod','customerSellingPrice','gstInclusion','effectiveFrom','status'],fields:[['name','Package name','text',true],['description','Package notes','textarea'],['kitCategoryId','Solar kit category','kitCategoryId',true],['systemConfigurationId','System capacity and classification','systemConfigurationId',true],['structureConfigurationId','Mounting structure and supply scope','structureConfigurationId',true],['bomTemplateId','Bill of materials','bomTemplateId',true],['pricingMethod','Package pricing method','packagePricingMethod',true],['markupPercent','Cost-plus markup (%)','number'],['marginPercent','Target gross margin (%)','number'],['ratePerKw','Selling rate per kW (₹)','number'],['capacityBasis','Per-kW capacity basis','capacityBasis'],['customerSellingPrice','Fixed price / calculated price (₹)','number'],['allowBelowCost','Allow approved below-cost price','boolean'],['belowCostReason','Below-cost approval reason','text'],['gstProfileId','GST profile','gstProfileId',true],['gstInclusion','GST treatment','gstInclusion',true],['effectiveFrom','Effective from','date'],['effectiveTo','Effective to','date'],['status','Status','status']]},
 {collection:'gstProfiles',title:'GST Profiles',columns:['name','effectiveRate','effectiveFrom','effectiveTo','status'],fields:[['name','Profile name','text',true],['allocations','Tax allocation rows (JSON)','json',true],['effectiveFrom','Effective from','date'],['effectiveTo','Effective to','date'],['status','Status','status']]},
 {collection:'subsidyConfigurations',title:'Subsidy Schemes',columns:['name','customerCategory','systemType','minimumCapacityKw','maximumCapacityKw','maximumSubsidy','status'],fields:[['name','Scheme name','text',true],['customerCategory','Customer category','customerCategory'],['systemType','Eligible system type','systemType'],['panelClassification','Eligible panel classification','panelClassification'],['minimumCapacityKw','Minimum capacity (kWp)','number'],['maximumCapacityKw','Maximum capacity (kWp)','number'],['subsidyAmount','Subsidy amount','number'],['capacitySlabs','Capacity slabs (JSON)','json'],['maximumSubsidy','Maximum subsidy','number'],['state','Applicable state','text'],['eligibilityConditions','Eligibility conditions','textarea'],['effectiveFrom','Effective from','date'],['effectiveTo','Effective to','date'],['status','Status','status']]},
 {collection:'optionalUpgrades',title:'Optional Materials & Upgrades',columns:['name','customerUnitPrice','uom','gstRate','status'],fields:[['name','Upgrade name','text',true],['description','Description','textarea'],['compatibleConfigurations','Compatible system IDs (JSON)','json'],['replacesComponentId','Replaces BOM material ID','text'],['customerUnitPrice','Customer unit price','number'],['quantity','Default quantity','number'],['uom','Unit of measure','text'],['gstRate','GST rate (%)','number'],['status','Status','status']]},
 {collection:'paymentTemplates',title:'Payment Milestones',columns:['name','milestones','status'],fields:[['name','Template name','text',true],['milestones','Milestones (JSON)','json',true],['status','Status','status']]},
 {collection:'quotationTemplates',title:'Quotation Templates',columns:['name','validityDays','paymentTemplateId','status'],fields:[['name','Template name','text',true],['validityDays','Validity (days)','number'],['paymentTemplateId','Default payment milestones','paymentTemplateId'],['gstProfileId','GST profile (reference)','gstProfileId'],['termsAndConditions','Terms and conditions','textarea'],['paymentTerms','Payment terms','textarea'],['customerScope','Customer scope','textarea'],['companyScope','Company scope','textarea'],['exclusions','Items excluded','textarea'],['warranty','Warranty terms','textarea'],['bankDetails','Customer payment details','textarea'],['authorizedSignatory','Authorized signatory','text'],['status','Status','status']]}
];
const CONFIGURATION_GROUPS=[
 {id:'materialMaster',title:'Material Master',modules:['materialCategories','materialMaster']},
 {id:'systemConfigurations',title:'System Configuration',modules:['systemConfigurations']},
 {id:'structureConfigurations',title:'Mounting Structures',modules:['structureConfigurations']},
 {id:'bomTemplates',title:'BOM Templates',modules:['bomTemplates']},
 {id:'solarPackages',title:'Solar Packages & Pricing',modules:['solarPackages','kitCategories','customerPriceBooks','optionalUpgrades']},
 {id:'commercialSettings',title:'Commercial Settings',modules:['gstProfiles','subsidyConfigurations','paymentTemplates','quotationTemplates']}
];
const HISTORY_TYPES={leads:'sales',quotations:'quotation',followups:'followup',payments:'collection',invoices:'invoice',creditNotes:'creditNote',paymentMilestones:'paymentMilestone',paymentReceipts:'paymentReceipt',installations:'project',surveys:'survey',subsidies:'subsidy',subsidyClaims:'subsidy',subsidyReceipts:'subsidy',loans:'loan',inventory:'inventory',amcs:'amc',serviceTickets:'serviceTicket',documentationTypes:'documentationType',workflowTemplates:'workflowTemplate',workflowRules:'workflowRule',documentTemplates:'documentationTemplate',portalApplications:'project',portalStatusEvents:'project',documentationTasks:'project',reminderRules:'project',kitCategories:'quotationConfig',materialCategories:'quotationConfig',materialMaster:'quotationConfig',systemConfigurations:'quotationConfig',structureConfigurations:'quotationConfig',bomTemplates:'quotationConfig',customerPriceBooks:'quotationConfig',solarPackages:'quotationConfig',gstProfiles:'quotationConfig',subsidyConfigurations:'quotationConfig',optionalUpgrades:'quotationConfig',paymentTemplates:'quotationConfig',quotationTemplates:'quotationConfig'};
const HISTORY_FIELD_LABELS={customerName:'Customer / company',phone:'Mobile number',city:'City / district',category:'Project category',capacityKw:'Capacity (kWp)',monthlyBill:'Monthly EB bill',source:'Lead source',stage:'Sales stage',nextFollowUp:'Next follow-up',assignedTo:'Assigned to',notes:'Remarks',leadId:'Customer / lead',systemType:'System type',price:'Quoted project value',status:'Status',validUntil:'Valid until',type:'Activity type',dueDate:'Due date',kind:'Milestone',amount:'Amount',invoiceNo:'Invoice number',invoiceType:'Invoice type',totalAmount:'Total amount',taxableAmount:'Taxable value',discountAmount:'Discount',paymentMode:'Payment mode',referenceNo:'Transaction reference',installer:'EPC contractor / installer',targetDate:'Planned completion',surveyDate:'Survey date',roofArea:'Roof area (sq. ft.)',shading:'Shading assessment',discom:'DISCOM',applicationNo:'Application number',applicationDate:'Application date',bank:'Lender / bank',quantity:'Quantity',brand:'Brand',gstRate:'GST rate',expiryDate:'Expiry date',ticketType:'Service issue',milestones:'Project checklist'};
const types=['Residential','Commercial','Industrial','Agricultural'];
const DATA_PAGE_SIZE=50,IMPORT_PAGE_SIZE=100,MAX_IMPORT_ROWS=20000,IMPORT_BATCH_SIZE=400,IMPORT_HISTORY_BATCH_SIZE=10;
const SOLAR_PACKAGE_PRICING_METHODS=['Automatic — sum of BOM','Cost plus markup','Target gross margin','Manual — fixed selling price','Per kW'];
const PLAN_LIMITS={free:{name:'Free',monthlyPrice:0,annualPrice:0,seats:1,roleCaps:{business_owner:1,sales_manager:0,sales_executive:0,project_manager:0,project_executive:0},features:['leads','followups','quotations']},starter:{name:'Starter',monthlyPrice:1999,annualPrice:19990,seats:3,roleCaps:{business_owner:1,sales_manager:1,sales_executive:0,project_manager:1,project_executive:0},features:['leads','followups','quotations']},business:{name:'Business',monthlyPrice:3999,annualPrice:39990,seats:5,roleCaps:{business_owner:1,sales_manager:0,sales_executive:2,project_manager:0,project_executive:2},features:['leads','followups','surveys','quotations','installations','payments','subsidies','loans','reports']},growth:{name:'Growth',monthlyPrice:8999,annualPrice:89990,seats:15,additionalUserPrice:200,roleCaps:{business_owner:1,sales_manager:1,sales_executive:6,project_manager:1,project_executive:6},features:['leads','followups','surveys','quotations','installations','payments','subsidies','loans','inventory','stockMovements','reports','afterSales','amcs','serviceTickets']}};
const PLAN_FEATURE_LABELS={leads:'Leads',followups:'Follow-ups',surveys:'Site surveys',quotations:'Solar quotations',installations:'Projects',payments:'Payments',subsidies:'Subsidy tracking',loans:'Loans',inventory:'Inventory',stockMovements:'Stock movements',reports:'Reports',afterSales:'After-sales',amcs:'AMC contracts',serviceTickets:'Service tickets'};
const TIER_FEATURES={payments:'business',subsidies:'business',loans:'business',reports:'business',inventory:'growth',stockMovements:'growth',afterSales:'growth',amcs:'growth',serviceTickets:'growth'};
function normalizeLeadStage(stage){return ({
'EB Bill Received':'Site Survey Scheduled',
'Survey Scheduled':'Site Survey Scheduled',
'Site Survey':'Site Survey Scheduled',
'Follow-up Pending':'Followup Scheduled',
'Follow-up In Progress':'Followup Scheduled',
'Followup In Progress':'Followup Scheduled',
'Follow-up InProgress':'Followup Scheduled',
'Follow-up Completed':'Followup Completed',
'Site Survey Pending':'Site Survey Scheduled',
'Site Survey In Progress':'Site Survey Scheduled',
'Site Survey InProgress':'Site Survey Scheduled',
'Loan Process InProgress':'LoanProcess InProgress',
'Loan Process In Progress':'LoanProcess InProgress',
'Loan Process Completed':'LoanProcess Completed',
'Quotation Sent':'Quotation Sent',
'Quote Sent':'Quotation Sent',
'Received':'Verified',
'Pending':'Promised'
})[stage]||stage}
function normalizeFollowupStatus(status){return ({Pending:'Scheduled','In Progress':'InProgress','In progress':'InProgress',Closed:'Completed'})[status]||status}
function normalizeSurveyStatus(status){return ({'In progress':'InProgress','In Progress':'InProgress',Started:'InProgress',Pending:'Scheduled',Closed:'Completed',Cancelled:'Completed'})[status]||status}
function normalizePaymentStatus(status){return ({Pending:'Promised',Received:'Verified',Advance:'Verified'})[status]||normalizeLeadStage(status)}
const terminalLeadStage=stage=>['Lost','Junk'].includes(stage);
const completedLeadStage=stage=>stage==='Won';
function verifiedPaymentsForLead(leadId){return (db.payments||[]).filter(payment=>payment.leadId===leadId&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status)))}
function contractValueForLead(leadId){const accepted=db.quotations.find(quote=>quote.leadId===leadId&&['Accepted','Converted to Project'].includes(normalizeQuotationStatus(quote.status)));return num(accepted?.customerPayable??accepted?.price)}
function verifiedCollectionPercent(leadId){const contract=contractValueForLead(leadId);if(contract<=0)return 0;const verifiedTotal=verifiedPaymentsForLead(leadId).reduce((sum,payment)=>{const taxable=num(payment.amount);const gst=num(payment.gstAmount)>0?num(payment.gstAmount):taxable*num(payment.gstRate)/100;return sum+taxable+gst},0);return Math.min(100,verifiedTotal/contract*100)}
function executionGateForLead(leadId){const percent=verifiedCollectionPercent(leadId);return {allowed:percent>=80||Boolean((db.installations||[]).find(project=>project.leadId===leadId)?.capexOverrideApproved),percent}}
function completionGateForProject(project){if(!project)return{allowed:false,reasons:['Project not found']};const reasons=[];if(progress(project)<100)reasons.push('All project milestones must be completed');if(!project.technicalSignoff?.approved)reasons.push('Technical sign-off is required');const percent=verifiedCollectionPercent(project.leadId);if(!isDemo&&percent<99.995)reasons.push(`100% verified financial reconciliation is required. Current verified collection is ${percent.toFixed(1)}%.`);return{allowed:reasons.length===0,reasons}}
async function syncLeadStatus(leadId){
 const lead=leadOf(leadId);if(!lead||terminalLeadStage(lead.stage)||completedLeadStage(lead.stage))return lead?.stage;
 const setStage=async stage=>{if(stage!==lead.stage){await writeRecord('leads',{stage,updatedAt:stamp()},leadId)}return stage};
 const activeLoans=(db.loans||[]).filter(loan=>loan.leadId===leadId&&!['Rejected','Closed'].includes(loan.status));
 if(activeLoans.some(loan=>['Sanctioned','Disbursed'].includes(loan.status)))return setStage('LoanProcess Completed');
 if(activeLoans.some(loan=>['Application','Submitted','Under Review','On Hold'].includes(loan.status)))return setStage('LoanProcess InProgress');
 const activeQuotes=(db.quotations||[]).filter(q=>q.leadId===leadId&&!['Rejected','Expired','Cancelled','Revised'].includes(normalizeQuotationStatus(q.status)));
 if(activeQuotes.some(q=>['Accepted','Converted to Project'].includes(normalizeQuotationStatus(q.status))))return setStage('Won');
 if(activeQuotes.some(q=>['Under Negotiation','Revision Requested'].includes(normalizeQuotationStatus(q.status))||q.status==='Negotiation'))return setStage('Negotiation');
 if(activeQuotes.some(q=>normalizeQuotationStatus(q.status)==='Sent'||q.status==='Quote Sent'||q.status==='Quotation Sent'))return setStage('Quotation Sent');
 if(activeQuotes.some(q=>['Draft','Approved','Pending Approval'].includes(normalizeQuotationStatus(q.status))||q.status==='Quotation Draft'))return setStage('Quotation Draft');
 const activeSurveys=(db.surveys||[]).filter(s=>s.leadId===leadId&&!['Closed','Cancelled'].includes(s.status));
 const surveyStatuses=activeSurveys.map(s=>normalizeSurveyStatus(s.status));
 if(surveyStatuses.some(status=>status==='Completed'))return setStage('Site Survey Completed');
 if(surveyStatuses.some(status=>status==='Scheduled'))return setStage('Site Survey Scheduled');
 if(activeSurveys.length)return setStage('Site Survey Scheduled');
 const activeFollowups=(db.followups||[]).filter(f=>f.leadId===leadId&&!['Closed','Cancelled'].includes(f.status));
 const followupStatuses=activeFollowups.map(f=>normalizeFollowupStatus(f.status));
 if(followupStatuses.some(status=>status==='Completed'))return setStage('Followup Completed');
 if(followupStatuses.some(status=>status==='InProgress'))return setStage(lead.stage==='Negotiation'||lead.stage==='Followup Negotiation'?'Followup Negotiation':'Followup Scheduled');
 if(activeFollowups.length)return setStage(lead.stage==='Negotiation'||lead.stage==='Followup Negotiation'?'Followup Negotiation':'Followup Scheduled');
 const childStages=['Followup Scheduled','Followup Completed','Site Survey Scheduled','Site Survey Completed','Quotation Draft','Quotation Sent','Negotiation','Followup Negotiation','LoanProcess InProgress','LoanProcess Completed'];
 if(childStages.includes(lead.stage))return setStage('New');
 return lead.stage;
}
async function closeTerminalLead(lead,reason){if(!terminalLeadStage(lead.stage))return;const now=stamp(),collections=['followups','surveys','quotations'];for(const collection of collections){for(const record of (db[collection]||[]).filter(item=>item.leadId===lead.id)){const closure=collection==='followups'?{status:'Closed',closedAt:now,closedReason:reason}:collection==='surveys'?{status:'Closed',closedAt:now,closedReason:reason}:{status:'Rejected',closedAt:now,closedReason:reason};await writeRecord(collection,closure,record.id)}}for(const payment of (db.payments||[]).filter(item=>item.leadId===lead.id&&item.status==='Promised'))await writeRecord('payments',{status:'Cancelled',closedAt:now,closedReason:reason},payment.id)}
const DEFAULT_PAYMENT_MILESTONES=[{name:'Advance',percent:10,trigger:'Before execution'},{name:'Execution',percent:70,trigger:'Before execution release'},{name:'Completion',percent:20,trigger:'After installation'}];
const INVOICE_TYPES=['Proforma Invoice','Tax Invoice','Stage Payment Request'];
const PAYMENT_MODES=['UPI','Bank transfer','Cheque','Cash','Payment gateway','Other'];
function defaultInvoiceSettings(){return {invoicePrefix:'INV',taxMode:'split',gstin:'',address:'',state:'',bankName:'',bankAccount:'',ifsc:'',paymentTerms:'Due within 15 days',reminderOffsets:[3,0,7],milestones:DEFAULT_PAYMENT_MILESTONES.map(item=>({...item}))}}
const PAGES={dashboard:['Dashboard','SALES COMMAND CENTER','See leads, surveys, installations and service work at a glance.'],leads:['Leads','CUSTOMER PIPELINE','Capture enquiries, assign owners and convert them into solar projects.'],followups:['Follow-ups','SALES ACTIVITIES','Stay on top of calls, meetings, site visits and upcoming tasks.'],surveys:['Site Surveys','FIELD ASSESSMENTS','Record roof, shading and DISCOM details for every site.'],quotations:['Quotations','GST SOLAR PROPOSALS','Build configured solar proposals with BOM, pricing, GST and subsidy estimates.'],quotationPreview:['Quotation Generator','PRODUCT-BASED QUOTATIONS','Build a solar proposal from inventory products, additional charges, GST and payment milestones.'],bomTemplates:['BOM Templates','REUSABLE BILL OF MATERIALS','Configure active material lists and quantity rules used by the Quotation Generator.'],quotationConfig:['Quotation Configuration','QUOTATION & PRICING SETUP','Manage tenant materials, system mappings, structures, BOMs, packages and commercial rules.'],documentation:['Documentation','DOCUMENTATION CONFIGURATION','Manage document types and versioned workflow templates.'],documentationTasks:['Documentation Tasks','PROJECT DOCUMENTATION WORK QUEUE','Review assigned document, authority and subsidy actions.'],installations:['Projects','PROJECT DELIVERY','Track ten solar installation milestones through handover.'],subsidies:['Subsidy Tracker','PM SURYA GHAR','Track subsidy applications from registration through disbursement.'],invoices:['Invoices','INVOICE MANAGEMENT','Create branded proforma, tax and stage-payment documents.'],payments:['Payments','PAYMENT TRACKING','Record payments, issue receipts and monitor outstanding balances.'],loans:['Loans','CUSTOMER FINANCING','Track solar financing applications, sanctions and disbursements.'],inventory:['Inventory & Catalog','STOCK MANAGEMENT','Manage product rates, GST defaults and available project stock.'],reports:['Reports','SALES & COLLECTIONS','Review lead sources, pipeline conversion and outstanding collections.'],afterSales:['After-Sales','AMC & SERVICE','Manage service tickets, AMC contracts and renewal dates.'],salesTeam:['Sales Team','SALES TEAM MANAGEMENT','Manage salespeople and sales team access.'],projectTeam:['Project Team','PROJECT TEAM MANAGEMENT','Manage project executives and project team access.'],profile:['My & Company Profile','ACCOUNT & QUOTATION DEFAULTS','Manage your account, company details and default quotation text.'],subscription:['Subscription','COMPANY SUBSCRIPTION','View subscription details and account limits.']};
let isDemo=true,fb={},currentUser=null,currentPage='dashboard',db={workspace:null,workspaces:[],users:[],leads:[],followups:[],quotations:[],salesOrders:[],installations:[],payments:[],invoices:[],creditNotes:[],paymentMilestones:[],paymentReceipts:[],paymentReminders:[],surveys:[],subsidies:[],subsidyClaims:[],subsidyReceipts:[],loans:[],inventory:[],catalog:[],solarKits:[],kitCategories:[],materialCategories:[],materialMaster:[],systemConfigurations:[],structureConfigurations:[],bomTemplates:[],customerPriceBooks:[],solarPackages:[],gstProfiles:[],subsidyConfigurations:[],optionalUpgrades:[],paymentTemplates:[],quotationTemplates:[],documentationTypes:[],workflowTemplates:[],workflowRules:[],documentTemplates:[],generationJobs:[],portalApplications:[],portalStatusEvents:[],documentationTasks:[],reminderRules:[],notificationOutbox:[],projectChecklists:[],checklistItems:[],documentVersions:[],documentReviews:[],uploadGrants:[],customerUploadGrants:[],uploadGrantEvents:[],consentRecords:[],stockMovements:[],amcs:[],serviceTickets:[],history:[]},selectedFilter='',searchText='',busy=false,leadImportRows=null,leadImportReady=false,leadImportPage=0,leadImportProgress=null,tablePages={},quotationConfigTab='solarPackages',quotationPreviewState=null,documentationTab='types';
PAGES.technicalInstallation=['Technical Installation','FIELD EXECUTION & QUALITY','Capture project equipment, installation checks, test records and customer acknowledgement.'];
db.technicalInstallations=[];
let technicalProjectId='',technicalStep=0,technicalDraft=null,technicalCameraStream=null,technicalCameraTimer=null;
const requestedDemo=new URLSearchParams(window.location.search).get('demo')==='1';
const requestedPlan=new URLSearchParams(window.location.search).get('plan');
const requestedDemoPlan=requestedDemo&&Object.prototype.hasOwnProperty.call(PLAN_LIMITS,requestedPlan)?requestedPlan:null;
const demoStorageKey=requestedDemo?'solardesk-customer-demo-v1':'solardesk-demo-v2';
const demoUserStorageKey=requestedDemo?'solardesk-customer-demo-user':'solardesk-demo-user';
const DEMO_COMPANY_NAME='Sample Solar Co.';
let firebaseInitPromise=null,firebaseReady=false,restoredPageIdentity='';
const uid=()=>currentUser?.uid||currentUser?.id;
const pageStorageKey=()=>`solardesk-current-page:${isDemo?'demo':'live'}:${uid()||'anonymous'}`;
function restoreCurrentPage(){
 const key=pageStorageKey();if(restoredPageIdentity===key)return;restoredPageIdentity=key;
 try{const saved=localStorage.getItem(key);if(saved&&PAGES[saved]&&featurePageAllowed(saved))currentPage=saved}catch(error){console.warn('Unable to restore the last page',error)}
}
function persistCurrentPage(){try{localStorage.setItem(pageStorageKey(),currentPage)}catch(error){console.warn('Unable to save the current page',error)}}
const tenantId=()=>isDemo||superAdmin()?(db.workspace?.id||''):(currentUser?.tenantId||'');
const canonicalRole=role=>({admin:'business_owner',manager:'sales_manager',sales:'sales_executive'})[role]||role;
const normalizeUser=user=>({...user,role:canonicalRole(user.role)});
const normalizePlanId=plan=>plan==='scale'?'growth':plan;
const workspacePlan=()=>PLAN_LIMITS[normalizePlanId(db.workspace?.plan)]||PLAN_LIMITS.starter;
const planHasFeature=feature=>superAdmin()||workspacePlan().features.includes(feature);
const featureMinimumPlan=feature=>TIER_FEATURES[feature]||'starter';
const planSeatLimit=()=>workspacePlan().seats;
const planSeatLabelFor=seats=>Number.isFinite(seats)?`${seats} ${seats===1?'user':'users'}`:'unlimited users';
const planSeatLabel=()=>planSeatLabelFor(planSeatLimit());
const planSeatUsageLabel=count=>Number.isFinite(planSeatLimit())?`${count} of ${planSeatLabel()} active`:`${count} active users · unlimited`;
const planSeatDescription=planId=>({free:'1 Business Owner',starter:'1 Business Owner\n1 Sales Manager\n1 Project Manager',business:'1 Business Owner\n2 Sales Team members\n2 Project Team members',growth:'1 Business Owner\n7 Sales Team members\n7 Project Team members'})[normalizePlanId(planId)]||'';
const planRoleLimit=(role,plan=workspacePlan())=>plan.roleCaps?.[canonicalRole(role)]??0;
const activeRoleCount=(role,users=db.users,exceptId='')=>users.filter(user=>user.active===true&&user.id!==exceptId&&canonicalRole(user.role)===canonicalRole(role)).length;
const teamPlanRoles=(team,existing)=>{const roles=superAdmin()?['business_owner',...teamRoles(team)]:businessManager()?teamRoles(team):[memberRole(team)];return roles.filter(role=>canonicalRole(existing?.role)===role||activeRoleCount(role,db.users,existing?.active===true?existing.id:'')<planRoleLimit(role))};
const teamHasAvailableRole=team=>canManageTeam(team)&&teamPlanRoles(team).some(role=>activeRoleCount(role)<planRoleLimit(role));
function updatePublicPricing(){document.querySelectorAll('[data-plan-monthly]').forEach(element=>{const plan=PLAN_LIMITS[element.dataset.planMonthly];if(plan)element.textContent=money(plan.monthlyPrice)});document.querySelectorAll('[data-plan-annual]').forEach(element=>{const plan=PLAN_LIMITS[element.dataset.planAnnual];if(plan)element.textContent=plan.annualPrice?`${money(plan.annualPrice)} / year`:'Self-service only'});document.querySelectorAll('[data-plan-seats]').forEach(element=>{const plan=PLAN_LIMITS[element.dataset.planSeats];if(plan)element.replaceChildren(...planSeatDescription(element.dataset.planSeats).split('\n').map(text=>{const line=document.createElement('span');line.textContent=text;return line}))})}
const companyName=()=>superAdmin()?db.workspace?.name||'Select a company':db.workspace?.name||(isDemo?DEMO_COMPANY_NAME:window.SOLARCRM_COMPANY_NAME||'Solar Company Name');
const businessManager=()=>currentUser?.role==='business_owner'||currentUser?.role==='admin'||superAdmin();
const superAdmin=()=>currentUser?.role==='super_admin';
const salesManager=()=>currentUser?.role==='sales_manager'||currentUser?.role==='manager';
const projectManager=()=>currentUser?.role==='project_manager';
const canManageSolarKits=()=>businessManager()||salesManager()||projectManager();
const canManageQuotationConfig=collection=>businessManager()||salesManager()&&['customerPriceBooks','paymentTemplates'].includes(collection);
const elevated=()=>businessManager()||salesManager()||projectManager();
const canManageInventory=()=>elevated();
const canManageTeam=team=>businessManager()||(team==='sales'&&salesManager())||(team==='project'&&projectManager());
const canViewTeam=team=>canManageTeam(team)||(team==='sales'&&projectManager());
const memberRole=team=>team==='sales'?'sales_executive':'project_executive';
const teamRoles=team=>team==='sales'?['sales_manager','sales_executive']:['project_manager','project_executive'];
const roleLabel=role=>({super_admin:'Super Admin',business_owner:'Business Owner',admin:'Business Owner',sales_manager:'Sales Manager',manager:'Sales Manager',sales_executive:'Sales Executive',sales:'Sales Executive',project_manager:'Project Manager',project_executive:'Project Executive'})[role]||role||'Team member';
const $app=$('#app');
function userPlanLimitError(existing,profile){if(!profile.active)return'';if(existing?.active===true&&canonicalRole(existing.role)===canonicalRole(profile.role))return'';const role=canonicalRole(profile.role),limit=planRoleLimit(role),count=activeRoleCount(role,db.users,existing?.active===true?existing.id:'');if(count+1>limit)return limit===0?`${workspacePlan().name} does not include ${roleLabel(role)} accounts.`:`${workspacePlan().name} allows up to ${limit} ${roleLabel(role)}${limit===1?'':'s'}.`;return''}
function applyDemoPlan(planId){const plan=PLAN_LIMITS[planId];if(!isDemo||!plan)throw Error('Choose a valid plan from the demo portal.');db.workspace.plan=planId;const eligible=db.users.filter(user=>user.role!=='super_admin'),priority=user=>['business_owner','admin'].includes(user.role)?0:user.id===uid()?1:2,remainingCaps={...plan.roleCaps},activeUsers=eligible.filter(user=>user.active===true).sort((a,b)=>priority(a)-priority(b));let deactivatedCount=0,activatedCount=0;for(const user of activeUsers){const role=canonicalRole(user.role);if((remainingCaps[role]||0)>0){if(Number.isFinite(remainingCaps[role]))remainingCaps[role]--}else{user.active=false;user.seatLimitDeactivated=true;deactivatedCount++}}const activeCounts=Object.fromEntries(Object.keys(plan.roleCaps).map(role=>[role,activeRoleCount(role,eligible)]));for(const user of eligible.filter(user=>user.active!==true&&user.seatLimitDeactivated!==false).sort((a,b)=>priority(a)-priority(b))){const role=canonicalRole(user.role),cap=planRoleLimit(role,plan);if((activeCounts[role]||0)<cap){user.active=true;user.seatLimitDeactivated=false;activeCounts[role]++;activatedCount++}}db.workspace.activeUserCount=eligible.filter(user=>user.active===true).length;const signedInUser=db.users.find(user=>user.id===uid());if(signedInUser&&signedInUser.role!=='super_admin'&&!signedInUser.active){const fallback=db.users.find(user=>user.active===true&&['business_owner','admin'].includes(user.role))||db.users.find(user=>user.active===true&&user.role!=='super_admin');if(fallback){currentUser=normalizeUser(fallback);try{localStorage.setItem(demoUserStorageKey,fallback.id)}catch{}}}saveDemo();return {activatedCount,deactivatedCount}}
function planSeatChangeNote(changes,seats){const parts=[];if(changes.deactivatedCount)parts.push(`${changes.deactivatedCount} account${changes.deactivatedCount===1?' was':'s were'} disabled`);if(changes.activatedCount)parts.push(`${changes.activatedCount} previously plan-disabled account${changes.activatedCount===1?' was':'s were'} reactivated`);return parts.length?` ${parts.join('; ')} to fit the ${planSeatLabelFor(seats)} plan allocation.`:''}
function documentationEnabled(){return isDemo || superAdmin() || db.workspace?.documentationEnabled===true}
function featurePageAllowed(page){if(page==='documentation')return documentationEnabled()&&businessManager();if(page==='documentationTasks')return documentationEnabled()&&!superAdmin();if(page==='technicalInstallation')return !superAdmin()&&planHasFeature('installations')&&(businessManager()||salesManager()||projectManager()||currentUser?.role==='project_executive');if(['quotationPreview','quotations','bomTemplates'].includes(page))return !superAdmin()&&planHasFeature('quotations');if(page==='quotationConfig')return false;if(superAdmin())return Boolean(PAGES[page]);if(page==='salesTeam')return canViewTeam('sales');if(page==='projectTeam')return canViewTeam('project');const feature=page==='invoices'?'payments':page;return page==='dashboard'||page==='leads'||page==='profile'||page==='subscription'||planHasFeature(feature)}
function updateSalesLinks(){
 const email=String(window.SOLARCRM_SALES_EMAIL||'').trim(),phone=String(window.SOLARCRM_WHATSAPP_NUMBER||'').replace(/\D/g,''),salesPhone=String(window.SOLARCRM_SALES_PHONE||'').replace(/\D/g,''),booking=String(window.SOLARCRM_DEMO_BOOKING_URL||'').trim();
 const validEmail=/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email),validPhone=phone.length>=8,validSalesPhone=salesPhone.length>=10&&salesPhone.length<=15;
 let validBooking=false;try{validBooking=new URL(booking).protocol==='https:'}catch{}
 document.querySelectorAll('[data-contact-email]').forEach(link=>{link.classList.toggle('hidden',!validEmail);if(validEmail){link.href=`mailto:${email}`;link.textContent=link.classList.contains('public-footer-contact-value')?email:link.closest('.demo-banner-actions')?'Email sales':'Email the sales team'}})
 document.querySelectorAll('[data-contact-whatsapp]').forEach(link=>{link.classList.toggle('hidden',!validPhone);if(validPhone)link.href=`https://wa.me/${phone}`})
 document.querySelectorAll('[data-contact-phone]').forEach(link=>{const isTopbarCall=link.classList.contains('demo-topbar-call');link.classList.toggle('hidden',!validSalesPhone||(isTopbarCall&&!requestedDemo));if(validSalesPhone){const displayPhone=salesPhone.startsWith('91')&&salesPhone.length===12?`+91 ${salesPhone.slice(2)}`:`+${salesPhone}`;link.href=`tel:+${salesPhone}`;link.textContent=link.classList.contains('public-footer-contact-value')?displayPhone:`Call ${displayPhone}`}})
 document.querySelectorAll('[data-footer-contact-email]').forEach(section=>section.classList.toggle('hidden',!validEmail))
 document.querySelectorAll('[data-footer-contact-phone]').forEach(section=>section.classList.toggle('hidden',!validSalesPhone))
 document.querySelectorAll('[data-demo-booking]').forEach(link=>{link.classList.toggle('hidden',!validBooking);if(validBooking)link.href=booking})
 document.querySelectorAll('[data-sales-contact]').forEach(group=>group.classList.toggle('hidden',!(validEmail||validPhone||validSalesPhone||validBooking)))
 const note=$('[data-contact-setup]');if(note)note.classList.toggle('hidden',validEmail||validPhone||validSalesPhone||validBooking)
}
function toast(msg,error=false){const div=document.createElement('div');div.className='toast'+(error?' error':'');div.textContent=msg;$('#toast-root').appendChild(div);setTimeout(()=>div.remove(),3400)}
function isoOffset(days){let d=new Date();d.setDate(d.getDate()+days);return d.toLocaleDateString('en-CA')}
function demoPaymentMilestones(quotations,salesOrders,installations,settings){
 return salesOrders.flatMap(order=>{
  const quote=quotations.find(item=>item.id===order.quotationId&&normalizeQuotationStatus(item.status)==='Accepted');
  if(!quote)return[];
  const project=installations.find(item=>item.orderId===order.id||item.quotationId===quote.id)||installations.find(item=>item.leadId===order.leadId),projectId=project?.id||order.projectId||`PROJECT-${order.id}`,plan=quote.paymentPlan?.length?quote.paymentPlan:settings.milestones||DEFAULT_PAYMENT_MILESTONES;
  return plan.map((item,index)=>({id:`DEMO-PM-${order.id}-${index+1}`,projectId,leadId:order.leadId,assignedTo:order.assignedTo,name:item.name,trigger:item.trigger||item.name,percent:num(item.percent),amount:num(item.amount)||Math.round(num(order.contractValue)*num(item.percent))/100,status:'Pending',sequence:index+1,createdAt:order.createdAt||stamp(),createdBy:order.createdBy||'demo-admin'}))
 })
}
function seed(){
 const names=['Priya Raman','Arun Kumar','Meena Raj','Karthik S','Deepa N','Suresh P','Vignesh R','Nisha Devi','Fathima S','Harish V','Gokul T','Lakshmi K'];
 const users=[{id:'demo-admin',name:'Business Owner',email:'owner@example.com',role:'business_owner',active:true},{id:'demo-sales-manager',name:'Sales Manager',email:'sales.manager@example.com',role:'sales_manager',active:true},{id:'demo-project-manager',name:'Project Manager',email:'project.manager@example.com',role:'project_manager',active:true},...names.slice(0,7).map((name,i)=>({id:'demo-sales-'+(i+1),name,email:'staff'+(i+1)+'@example.com',role:'sales_executive',active:true})),...names.slice(0,5).map((name,i)=>({id:'demo-project-'+(i+1),name:name+' (Project)',email:'project'+(i+1)+'@example.com',role:'project_executive',active:true}))];
 const customers=['Green Leaf Hotel','Ravi Residence','Sunrise Textiles','Bright Future School','ABC Restaurant','Kumar Residence','Oasis Wedding Hall','Metro Traders','Sri Ganesh Industries','Lakshmi Clinic','Vasantham Apartments','Delta Motors','KPR Warehouse','Coastal Resorts','Arun Home','Evergreen Mall','Ponni Rice Mill','Royal Bakery'];
 const city=['Chennai','Trichy','Coimbatore','Madurai','Chennai','Salem','Kelambakkam','Erode','Hosur','Trichy','Chennai','Thanjavur','Chennai','Pondicherry','Trichy','Perumbakkam','Villupuram','Kallakurichi'];
 const cap=[50,5,100,20,30,3,75,15,120,10,40,25,80,60,6,150,100,8];
 const status=['Quotation Sent','Contacted','Negotiation','Site Survey Scheduled','New','Site Survey Scheduled','Won','Negotiation','Won','Quotation Sent','Site Survey Scheduled','Lost','Won','Contacted','New','Quotation Sent','Won','New'];
 const leads=customers.map((customerName,i)=>({id:'L-'+String(i+1).padStart(3,'0'),customerName,phone:'9'+String(100000000+i*89331).padStart(9,'0'),city:city[i],category:cap[i]<=10?'Residential':cap[i]>=100?'Industrial':'Commercial',capacityKw:cap[i],monthlyBill:Math.round(cap[i]*460),source:SOURCES[i%SOURCES.length],assignedTo:users[(i%7)+3].id,stage:status[i],nextFollowUp:isoOffset((i%9)-4),notes:i%3===0?'Customer requested competitive pricing and a detailed site assessment.':'',createdAt:new Date(Date.now()-(i+2)*86400000).toISOString(),createdBy:users[(i%7)+3].id,updatedAt:stamp()}));
 const quotations=leads.filter(l=>['Quotation Sent','Negotiation','Won','Lost'].includes(l.stage)).map((l,i)=>{const taxableValue=Math.round(l.capacityKw*(l.capacityKw<=10?53000:43000)),gstRate=DEFAULT_GST_RATE,gstAmount=Math.round(taxableValue*gstRate/100),price=taxableValue+gstAmount,centralSubsidy=centralSubsidyEstimate(l.capacityKw,l.category);return {id:'Q-'+String(i+1).padStart(3,'0'),leadId:l.id,assignedTo:l.assignedTo,capacityKw:l.capacityKw,taxableValue,gstRate,gstAmount,cgstAmount:gstAmount/2,sgstAmount:gstAmount/2,price,customerPayable:Math.max(0,price-centralSubsidy),centralSubsidy,stateSubsidy:0,lineItems:[{productName:'Solar project supply and installation (demo)',quantity:1,unitPrice:taxableValue,gstRate}],status:l.stage==='Won'?'Accepted':l.stage==='Lost'?'Rejected':i%3===0?'Revised':'Sent',systemType:i%4===0?'Hybrid':'On-grid',validUntil:isoOffset(30),...DEFAULT_QUOTATION_TERMS,notes:'Sample proposal only. Confirm product-specific GST, installation scope and current subsidy eligibility before issuing.',createdAt:stamp(),createdBy:l.assignedTo}});
 const followups=leads.slice(0,15).map((l,i)=>({id:'F-'+i,leadId:l.id,assignedTo:l.assignedTo,type:['Phone Call','WhatsApp','Site Visit','Customer Meeting'][i%4],dueDate:isoOffset((i%9)-4),status:i%5===0?'Completed':'Scheduled',notes:i%2?'Discuss pricing and timelines.':'Collect EB bill and arrange technical visit.',createdBy:l.assignedTo,createdAt:stamp()}));
 const installations=leads.filter(l=>l.stage==='Won').map((l,i)=>({id:formatProjectId(i+1),projectNo:formatProjectId(i+1),sequence:i+1,leadId:l.id,assignedTo:users[10+(i%5)].id,capacityKw:l.capacityKw,status:INSTALLSTATUS[(i*2+1)%INSTALLSTATUS.length],targetDate:isoOffset(14+i*7),installer:'Partner EPC '+(i+1),notes:'Material order and site coordination in progress.',createdAt:stamp(),createdBy:l.assignedTo}));
 const payments=installations.map((p,i)=>({id:'P-'+i,leadId:p.leadId,assignedTo:p.assignedTo,kind:'Advance',amount:Math.round(p.capacityKw*43000*.2),status:i%3===0?'Pending':'Received',dueDate:isoOffset(i-3),createdAt:stamp(),createdBy:p.assignedTo}));
 const demoSolarData=createDemoSolarData(stamp());
 const inventory=createDemoInventoryProducts(demoSolarData);
 const solarKits=demoSolarData.solarKits.map(kit=>({...kit,createdBy:'demo-admin'}));
 const surveys=[
  {id:'SUR-001',leadId:'L-002',assignedTo:'demo-project-1',surveyDate:isoOffset(-4),status:'Completed',roofArea:920,shading:'Light',discom:'TANGEDCO',connectionPhase:'Single phase',photoLinks:[],notes:'South-facing terrace; clear access and good panel layout.',createdAt:stamp(),createdBy:'demo-project-1'},
  {id:'SUR-002',leadId:'L-006',assignedTo:'demo-project-2',surveyDate:isoOffset(1),status:'Scheduled',roofArea:640,shading:'None',discom:'TANGEDCO',connectionPhase:'Single phase',photoLinks:[],notes:'Confirm roof access with customer before visit.',createdAt:stamp(),createdBy:'demo-project-2'},
  {id:'SUR-003',leadId:'L-007',assignedTo:'demo-project-3',surveyDate:isoOffset(-1),status:'InProgress',roofArea:5600,shading:'Moderate',discom:'TANGEDCO',connectionPhase:'Three phase',photoLinks:[],notes:'Industrial roof inspection; verify structural load with EPC.',createdAt:stamp(),createdBy:'demo-project-3'}
 ];
 const subsidies=[
  {id:'SUB-001',leadId:'L-002',assignedTo:leads[1].assignedTo,applicationNo:'PM-SG-2026-00128',status:'Under Review',capacityKw:5,amount:78000,applicationDate:isoOffset(-62),notes:'Documents submitted; follow up with DISCOM on application status.',createdAt:stamp(),createdBy:leads[1].assignedTo},
  {id:'SUB-002',leadId:'L-006',assignedTo:leads[5].assignedTo,applicationNo:'PM-SG-2026-00374',status:'Documents Submitted',capacityKw:3,amount:78000,applicationDate:isoOffset(-12),notes:'Bank details and installation photographs submitted.',createdAt:stamp(),createdBy:leads[5].assignedTo},
  {id:'SUB-003',leadId:'L-010',assignedTo:leads[9].assignedTo,applicationNo:'PM-SG-2026-00091',status:'Disbursed',capacityKw:10,amount:78000,applicationDate:isoOffset(-50),approvedDate:isoOffset(-28),disbursedDate:isoOffset(-7),notes:'Subsidy credited to customer bank account.',createdAt:stamp(),createdBy:leads[9].assignedTo}
 ];
 const loans=[
  {id:'LOAN-001',leadId:'L-002',assignedTo:leads[1].assignedTo,bank:'State Bank of India',applicationNo:'SBI-SOLAR-20481',amount:185000,status:'Under Review',appliedOn:isoOffset(-8),notes:'Customer submitted income and address documents.',createdAt:stamp(),createdBy:leads[1].assignedTo},
  {id:'LOAN-002',leadId:'L-007',assignedTo:leads[6].assignedTo,bank:'Canara Bank',applicationNo:'CB-SOLAR-11802',amount:1250000,status:'Sanctioned',appliedOn:isoOffset(-24),sanctionedOn:isoOffset(-5),notes:'Sanction letter received; coordinate disbursement with EPC.',createdAt:stamp(),createdBy:leads[6].assignedTo},
  {id:'LOAN-003',leadId:'L-009',assignedTo:leads[8].assignedTo,bank:'Indian Bank',applicationNo:'IB-ROOFTOP-90314',amount:950000,status:'Disbursed',appliedOn:isoOffset(-42),sanctionedOn:isoOffset(-28),disbursedOn:isoOffset(-14),notes:'First tranche released for equipment procurement.',createdAt:stamp(),createdBy:leads[8].assignedTo}
 ];
 const stockMovements=[
  {id:'SM-001',productId:'SKU-PANEL-550',productName:'550W Mono PERC Solar Panel',direction:'issue',quantity:4,unit:'piece',leadId:'L-007',assignedTo:'demo-project-1',movementDate:isoOffset(-3),notes:'Issued to residential rooftop project.',createdAt:stamp(),createdBy:'demo-admin'},
  {id:'SM-002',productId:'SKU-INV-5KW',productName:'5 kW On-grid Inverter',direction:'issue',quantity:1,unit:'piece',leadId:'L-007',assignedTo:'demo-project-1',movementDate:isoOffset(-2),notes:'Inverter allocated for installation.',createdAt:stamp(),createdBy:'demo-admin'},
  {id:'SM-003',productId:'SKU-CABLE-1M',productName:'DC Solar Cable',direction:'receive',quantity:500,unit:'meter',leadId:'',assignedTo:'demo-admin',movementDate:isoOffset(-1),notes:'New cable stock received from supplier.',createdAt:stamp(),createdBy:'demo-admin'}
 ];
 const amcs=[
  {id:'AMC-001',leadId:'L-009',assignedTo:'demo-project-1',contractNo:'AMC-2026-041',scope:'Annual inverter health check and panel cleaning',startDate:isoOffset(-340),expiryDate:isoOffset(18),annualValue:18000,status:'Active',notes:'Renewal reminder needed this month.',createdAt:stamp(),createdBy:'demo-project-1'},
  {id:'AMC-002',leadId:'L-007',assignedTo:'demo-project-2',contractNo:'AMC-2026-027',scope:'Preventive maintenance and remote performance monitoring',startDate:isoOffset(-110),expiryDate:isoOffset(255),annualValue:24000,status:'Active',notes:'Annual service visit due next quarter.',createdAt:stamp(),createdBy:'demo-project-2'},
  {id:'AMC-003',leadId:'L-013',assignedTo:'demo-project-3',contractNo:'AMC-2025-009',scope:'Inverter and net-meter service support',startDate:isoOffset(-420),expiryDate:isoOffset(-55),annualValue:36000,status:'Expired',notes:'Contract expired; customer has not confirmed renewal.',createdAt:stamp(),createdBy:'demo-project-3'}
 ];
 const serviceTickets=[
  {id:'TKT-001',leadId:'L-009',assignedTo:'demo-project-1',ticketNo:'SRV-2026-014',ticketType:'Inverter fault',priority:'High',openedOn:isoOffset(-2),dueDate:isoOffset(1),status:'In Progress',notes:'Inverter reports intermittent grid fault; technician visit scheduled.',createdAt:stamp(),createdBy:'demo-project-1'},
  {id:'TKT-002',leadId:'L-007',assignedTo:'demo-project-2',ticketNo:'SRV-2026-011',ticketType:'Panel output',priority:'Normal',openedOn:isoOffset(-8),dueDate:isoOffset(-2),status:'Waiting for Customer',notes:'Requested a photo of the inverter display and monitoring app.',createdAt:stamp(),createdBy:'demo-project-2'},
  {id:'TKT-003',leadId:'L-013',assignedTo:'demo-project-3',ticketNo:'SRV-2026-006',ticketType:'Net meter',priority:'Normal',openedOn:isoOffset(-18),dueDate:isoOffset(-10),status:'Resolved',notes:'Net-meter reading mismatch corrected after DISCOM inspection.',createdAt:stamp(),createdBy:'demo-project-3'}
 ];
 const salesOrders=quotations.filter(q=>q.status==='Accepted').map((q,i)=>({id:'SO-'+String(i+1).padStart(3,'0'),leadId:q.leadId,quotationId:q.id,assignedTo:q.assignedTo,status:'Confirmed',contractBasis:'GST inclusive',initialDepositPercent:20,contractValue:q.customerPayable??q.price,createdAt:q.createdAt,createdBy:q.createdBy}));
 const invoiceSettings=defaultInvoiceSettings(),paymentMilestones=demoPaymentMilestones(quotations,salesOrders,installations,invoiceSettings);
 const documentationTypes=[
  {id:'DOC-ELECTRICITY-BILL',tenantId:'demo-workspace',code:'CUSTOMER_ELECTRICITY_BILL',name:'Electricity bill',description:'Latest customer electricity bill',category:'Customer',allowedMimeTypes:['application/pdf','image/jpeg','image/png'],maxBytes:10485760,sensitivity:'NORMAL',source:'UPLOAD',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'DOC-IDENTITY-PROOF',tenantId:'demo-workspace',code:'CUSTOMER_IDENTITY_PROOF',name:'Identity/address proof',description:'Customer identity and address document',category:'Customer',allowedMimeTypes:['application/pdf','image/jpeg','image/png'],maxBytes:10485760,sensitivity:'RESTRICTED',source:'UPLOAD',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'DOC-PORTAL-ACK',tenantId:'demo-workspace',code:'AUTHORITY_PORTAL_ACKNOWLEDGEMENT',name:'Portal acknowledgement',description:'Official portal acknowledgement',category:'Authority',allowedMimeTypes:['application/pdf','image/jpeg','image/png'],maxBytes:10485760,sensitivity:'NORMAL',source:'AUTHORITY',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'DOC-SLD',tenantId:'demo-workspace',code:'TECHNICAL_SLD',name:'Single-line diagram',description:'Approved electrical single-line diagram',category:'Technical',allowedMimeTypes:['application/pdf'],maxBytes:10485760,sensitivity:'NORMAL',source:'GENERATED',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'DOC-INSTALLATION-REPORT',tenantId:'demo-workspace',code:'INSTALLATION_REPORT',name:'Installation report',description:'Internal project installation summary; not an authority certificate',category:'Technical',allowedMimeTypes:['application/pdf'],maxBytes:10485760,sensitivity:'NORMAL',source:'GENERATED',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'DOC-EQUIPMENT-SERIAL-SHEET',tenantId:'demo-workspace',code:'EQUIPMENT_SERIAL_SHEET',name:'Equipment serial sheet',description:'Internal equipment inventory sheet',category:'Technical',allowedMimeTypes:['application/pdf'],maxBytes:10485760,sensitivity:'NORMAL',source:'GENERATED',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'DOC-HANDOVER-ACK',tenantId:'demo-workspace',code:'HANDOVER_ACKNOWLEDGEMENT',name:'Handover acknowledgement',description:'Internal handover acknowledgement; not an authority approval',category:'Customer',allowedMimeTypes:['application/pdf'],maxBytes:10485760,sensitivity:'NORMAL',source:'GENERATED',active:true,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'}
 ];
 const workflowTemplates=[
  {id:'WF-TN-SUBSIDY-DRAFT',tenantId:'demo-workspace',name:'TN Residential On-grid Subsidy',version:1,lifecycle:'PUBLISHED',discomId:'TANGEDCO',customerCategory:'Residential',systemType:'On-grid',schemeCode:'PM_SURYA_GHAR',minCapacityKw:1,maxCapacityKw:10,priority:100,isTenantDefault:false,effectiveFrom:'2026-01-01',effectiveTo:'',createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'WF-TN-NONSUBSIDY-DRAFT',tenantId:'demo-workspace',name:'TN Residential Non-subsidy On-grid',version:1,lifecycle:'DRAFT',discomId:'TANGEDCO',customerCategory:'Residential',systemType:'On-grid',schemeCode:'NONE',minCapacityKw:1,maxCapacityKw:null,priority:50,isTenantDefault:false,effectiveFrom:'2026-01-01',effectiveTo:'',createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'WF-TN-OFFGRID-DRAFT',tenantId:'demo-workspace',name:'TN Off-grid / Hybrid',version:1,lifecycle:'DRAFT',discomId:'TANGEDCO',customerCategory:'Residential',systemType:'Off-grid',schemeCode:'NONE',minCapacityKw:null,maxCapacityKw:null,priority:50,isTenantDefault:false,effectiveFrom:'2026-01-01',effectiveTo:'',createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'}
 ];
 const workflowRules=[
  {id:'WR-001',tenantId:'demo-workspace',templateVersionId:'WF-TN-SUBSIDY-DRAFT',documentTypeId:'DOC-ELECTRICITY-BILL',stageCode:'Site Survey Scheduled',requirement:'REQUIRED',condition:{field:'schemeCode',operator:'equals',value:'PM_SURYA_GHAR'},assignedRole:'documentation_executive',reviewRequired:true,dueOffsetDays:2,anchorEvent:'PROJECT_CREATED',sortOrder:10,allowWaiver:false,allowMultiple:false,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'},
  {id:'WR-002',tenantId:'demo-workspace',templateVersionId:'WF-TN-SUBSIDY-DRAFT',documentTypeId:'DOC-PORTAL-ACK',stageCode:'Subsidy Disbursement',requirement:'CONDITIONAL',condition:{field:'schemeCode',operator:'equals',value:'PM_SURYA_GHAR'},assignedRole:'documentation_executive',reviewRequired:true,dueOffsetDays:30,anchorEvent:'APPLICATION_SUBMITTED',sortOrder:20,allowWaiver:true,allowMultiple:false,createdAt:stamp(),updatedAt:stamp(),createdBy:'demo-admin'}
 ];
 return {workspace:{id:'demo-workspace',name:DEMO_COMPANY_NAME,plan:requestedDemoPlan||'growth',active:true,documentationEnabled:true,activeUserCount:users.filter(user=>user.active&&user.role!=='super_admin').length},invoiceSettings,workspaces:[{id:'sample-company-1',name:'Aster Solar',plan:'free',active:true,activeUserCount:1},{id:'sample-company-2',name:'BluePeak Energy',plan:'starter',active:true,activeUserCount:3},{id:'sample-company-3',name:'Sunfield Renewables',plan:'growth',active:true,activeUserCount:12}],users,leads,followups,quotations,salesOrders,installations,technicalInstallations:[],payments,invoices:[],creditNotes:[],paymentMilestones,paymentReceipts:[],paymentReminders:[],surveys,subsidies,subsidyClaims:[],subsidyReceipts:[],loans,inventory,catalog:inventory.map(({id,name,category,brand,solarCapacityKw,panelCapacityWp,panelClassification,unit,unitRate,gstRate,quantityPerSystem,priceSlabs})=>({id,name,category,brand,solarCapacityKw,panelCapacityWp,panelClassification,unit,unitRate,gstRate,quantityPerSystem,priceSlabs})),solarKits,...demoSolarData.configurations,documentationTypes,workflowTemplates,workflowRules,documentTemplates:[],generationJobs:[],portalApplications:[],portalStatusEvents:[],documentationTasks:[],reminderRules:[],notificationOutbox:[],projectChecklists:[],checklistItems:[],documentVersions:[],documentReviews:[],uploadGrants:[],customerUploadGrants:[],uploadGrantEvents:[],consentRecords:[],stockMovements,amcs,serviceTickets,history:[]};
}
function saveDemo(){if(isDemo)try{localStorage.setItem(demoStorageKey,JSON.stringify(db))}catch(e){console.warn('Demo browser storage unavailable',e)}}
function mergeDemoQuotationConfigurations(configurations,defaults){
 if(Number(configurations.demoMaterialMasterVersion||0)<3){
  configurations.materialMaster=(defaults.materialMaster||[]).map(record=>({...record}));
  configurations.bomTemplates=[
   ...(configurations.bomTemplates||[]).filter(record=>!String(record.id||'').startsWith('DEMO-BOM-')),
   ...(defaults.bomTemplates||[]).map(record=>({...record}))
  ];
  configurations.demoMaterialMasterVersion=3;
 }
 if(Number(configurations.demoMaterialMasterVersion||0)<4){
  for(const record of defaults.materialMaster||[]){
   const existing=(configurations.materialMaster||[]).find(item=>item.id===record.id);
   if(!existing)continue;
   if(num(existing.customerUnitPrice)<=0&&num(record.customerUnitPrice)>0){
    existing.customerUnitPrice=record.customerUnitPrice;
    existing.pricingNote=record.pricingNote;
   }
   if(num(existing.capacityKwh)<=0&&num(record.capacityKwh)>0)existing.capacityKwh=record.capacityKwh;
  }
  configurations.demoMaterialMasterVersion=4;
 }
 if(Number(configurations.demoMaterialMasterVersion||0)<5){
  for(const collection of ['systemConfigurations','bomTemplates','solarPackages']){
   const records=configurations[collection]||[];
   for(const record of defaults[collection]||[]){
    const index=records.findIndex(item=>item.id===record.id);
    if(index>=0&&String(record.id||'').startsWith('DEMO-'))records[index]={...records[index],...record}
   }
   configurations[collection]=records
  }
  configurations.demoMaterialMasterVersion=5;
 }
 if(Number(configurations.demoMaterialMasterVersion||0)<6){
  for(const collection of ['materialMaster','bomTemplates']){
   const records=configurations[collection]||[];
   for(const record of defaults[collection]||[]){
    const index=records.findIndex(item=>item.id===record.id);
    if(index>=0&&String(record.id||'').startsWith(collection==='materialMaster'?'DEMO-MAT-':'DEMO-BOM-')){
     records[index]={...records[index],...record}
    }
   }
   configurations[collection]=records
  }
  configurations.demoMaterialMasterVersion=6;
 }
 if(Number(configurations.demoMaterialMasterVersion||0)<7){
  for(const record of defaults.bomTemplates||[]){
   const index=(configurations.bomTemplates||[]).findIndex(item=>item.id===record.id);
   if(index>=0&&String(record.id||'').startsWith('DEMO-BOM-')){
    configurations.bomTemplates[index]={...configurations.bomTemplates[index],...record}
   }
  }
  for(const record of defaults.materialMaster||[]){
   if(!['DEMO-MAT-DC-CABLE','DEMO-MAT-AC-CABLE','DEMO-MAT-EARTHING-KIT',
    'DEMO-MAT-EARTH-CABLE','DEMO-MAT-LIGHTNING-ARRESTER'].includes(record.id))continue;
   const existing=(configurations.materialMaster||[]).find(item=>item.id===record.id);
   if(existing){
    existing.description=record.description;
    existing.capacity=record.capacity;
   }
  }
  configurations.demoMaterialMasterVersion=7;
 }
 if(Number(configurations.demoMaterialMasterVersion||0)<8){
  configurations.materialMaster=[];
  configurations.bomTemplates=[];
  configurations.solarPackages=[];
  configurations.customerPriceBooks=[];
  configurations.demoMaterialMasterVersion=8;
 }
 if(Number(configurations.demoMaterialMasterVersion||0)<9)configurations.demoMaterialMasterVersion=9;
 for(const module of QUOTATION_CONFIG_MODULES){
  const collection=module.collection,records=configurations[collection]||[];
  for(const record of defaults[collection]||[]){
   const existing=records.find(item=>item.id===record.id);
   if(!existing){records.push(record);continue}
   if(collection==='materialMaster'&&String(existing.id||'').startsWith('DEMO-')){
    for(const field of ['capacityKwp','capacityKwh','pricingBasis']){
     if(existing[field]===undefined&&record[field]!==undefined)existing[field]=field==='pricingBasis'?'unit':record[field];
    }
   }
   if((collection==='bomTemplates'||collection==='customerPriceBooks')
    &&existing.id.startsWith('DEMO-')&&!existing.batteryConfiguration&&record.batteryConfiguration)
    existing.batteryConfiguration=record.batteryConfiguration;
   if(collection==='customerPriceBooks'&&record.id.startsWith('DEMO-PRICE-')){
    existing.customerSellingPrice=record.customerSellingPrice;
    existing.name=record.name;
    existing.priceBasis=record.priceBasis;
   }
   if(collection==='solarPackages'&&record.id.startsWith('DEMO-PACKAGE-')){
    existing.customerSellingPrice=record.customerSellingPrice;
    existing.priceBasis=record.priceBasis;
   }
   if(collection==='paymentTemplates'&&existing.id==='PAYMENT-DEFAULT'&&existing.status==='Draft')
    existing.status=record.status;
  }
  configurations[collection]=records
 }
 mergeDemoCatalogProducts(configurations,defaults);
 return configurations
}
function mergeDemoCatalogProducts(configurations,defaults){
 const refreshSeedProducts=Number(configurations.demoInventoryProductVersion||0)<2;
 configurations.inventory=(configurations.inventory||[]).filter(item=>!['SKU-INV-5KW','SKU-CABLE-1M'].includes(item.id));
 configurations.catalog=(configurations.catalog||[]).filter(item=>!['SKU-INV-5KW','SKU-CABLE-1M'].includes(item.id));
 const legacyNames={
  'SKU-3KW-NDCR-PANEL':['640 Wp Solar Panel · 3 kW NDCR'],
  'SKU-3KW-DCR-PANEL':['600 Wp Solar Panel · 3 kW DCR'],
  'SKU-3KW-INV-ONGRID-SP':['3 kW Single-Phase On-Grid Inverter'],
  'SKU-3KW-MONITORING':['Monitoring Device · 3 kW System'],
  'SKU-3KW-ACDB':['AC Distribution Box · 3 kW System'],
  'SKU-3KW-DCDB':['DC Combiner Box · 3 kW System'],
  'SKU-3KW-DC-CABLE':['DC Solar Cable · 3 kW System','DC Solar Cable'],
  'SKU-3KW-AC-CABLE':['AC Solar Cable · 3 kW System','AC Solar Cable'],
  'SKU-3KW-EARTH-CABLE':['Earthing Cable · 3 kW System','Earthing Cable'],
  'SKU-3KW-EARTHING-KIT':['Earthing Kit · 3 kW System','Earthing Kit'],
  'SKU-3KW-LIGHTNING-ARRESTER':['Lightning Arrester · 3 kW System','Lightning Arrester'],
  'SKU-3KW-ACCESSORIES':['Solar BOS Accessories · 3 kW System','Solar BOS Accessories']
 };
 const isSeedProduct=product=>product.id==='SKU-PANEL-550'||String(product.id||'').startsWith('SKU-3KW-')||String(product.id||'').startsWith('SKU-5KW-');
 const catalogFields=['id','name','category','brand','solarCapacityKw','panelCapacityWp','panelClassification',
  'unit','unitRate','gstRate','quantityPerSystem','priceSlabs'];
 for(const product of defaults.inventory||[]){
  let existing=configurations.inventory.find(item=>item.id===product.id);
  if(!existing&&isSeedProduct(product)){existing={...product};configurations.inventory.push(existing)}
  if(!existing)continue;
  if(refreshSeedProducts&&isSeedProduct(product))Object.assign(existing,product);
  if(!existing.solarCapacityKw&&product.solarCapacityKw)existing.solarCapacityKw=product.solarCapacityKw;
  if(!existing.panelCapacityWp&&product.panelCapacityWp)existing.panelCapacityWp=product.panelCapacityWp;
  if(!existing.panelClassification&&product.panelClassification)existing.panelClassification=product.panelClassification;
  if(product.unit)existing.unit=product.unit;
  if(product.quantityPerSystem!==undefined)existing.quantityPerSystem=product.quantityPerSystem;
  delete existing.capacity;
  if((legacyNames[existing.id]||[]).includes(existing.name))existing.name=product.name;
  const catalogProduct=configurations.catalog.find(item=>item.id===existing.id||item.inventoryId===existing.id);
  if(!catalogProduct&&isSeedProduct(product)){
   configurations.catalog.push(Object.fromEntries(catalogFields.filter(field=>existing[field]!==undefined).map(field=>[field,existing[field]])))
  }else{
   if(catalogProduct&&refreshSeedProducts&&isSeedProduct(product)){
    for(const field of catalogFields)if(existing[field]!==undefined)catalogProduct[field]=existing[field];
   }
   if(catalogProduct&&!catalogProduct.solarCapacityKw&&existing.solarCapacityKw)catalogProduct.solarCapacityKw=existing.solarCapacityKw;
   if(catalogProduct&&!catalogProduct.panelCapacityWp&&existing.panelCapacityWp)catalogProduct.panelCapacityWp=existing.panelCapacityWp;
   if(catalogProduct&&!catalogProduct.panelClassification&&existing.panelClassification)catalogProduct.panelClassification=existing.panelClassification;
   if(catalogProduct&&product.unit)catalogProduct.unit=product.unit;
   if(catalogProduct&&product.quantityPerSystem!==undefined)catalogProduct.quantityPerSystem=product.quantityPerSystem;
   if(catalogProduct)delete catalogProduct.capacity;
   if(catalogProduct&&(legacyNames[existing.id]||[]).includes(catalogProduct.name))catalogProduct.name=existing.name
  }
 }
 configurations.demoInventoryProductVersion=2;
}
function mergeDemoSolarKits(kits,defaults,refreshDemoSource=false){
 const emptyDefaultTemplates=new Set(['solar-kit-budgetary','solar-kit-standard','solar-kit-premium']);
 const result=(kits||[]).filter(kit=>!(emptyDefaultTemplates.has(kit.defaultTemplateId)
  &&Array.isArray(kit.pricing)&&kit.pricing.every(row=>num(row.price)===0)));
 for(const template of defaults){
  const existing=result.find(kit=>(template.defaultTemplateId&&kit.defaultTemplateId===template.defaultTemplateId)||kit.id===template.id);
  if(!existing){result.push(template);continue}
  existing.defaultTemplateId=existing.defaultTemplateId||template.defaultTemplateId;
  if(refreshDemoSource&&String(template.id||'').startsWith('DEMO-KIT-')){
   Object.assign(existing,template);
   continue
  }
  if(existing.id===template.id){
   existing.pricing=template.pricing;
   existing.priceBasis=template.priceBasis;
  }
  if(['Budgetary - 10.24 kWp Hybrid Solar Kit','Standard - 10.24 kWp Hybrid Solar Kit','EVVO 10.24 kWp Hybrid Solar Kit','Premium - 10.24 kWp Hybrid Solar Kit'].includes(existing.name))existing.name=template.name;
 }
 return result.map(kit=>({...normalizeSolarKitMaterials(kit),pricing:[]}));
}
function demoInit(){isDemo=true;let fresh=false;try{db=JSON.parse(localStorage.getItem(demoStorageKey)||'null')||seed();fresh=!localStorage.getItem(demoStorageKey)}catch{db=seed();fresh=true}const sample=fresh?db:seed();for(const collection of ['history','surveys','subsidies','subsidyClaims','subsidyReceipts','loans','inventory','catalog','solarKits','stockMovements','amcs','serviceTickets','salesOrders','workspaces','invoices','creditNotes','paymentMilestones','paymentReceipts','paymentReminders','documentationTypes','workflowTemplates','workflowRules','documentTemplates','generationJobs','portalApplications','portalStatusEvents','documentationTasks','technicalInstallations','reminderRules','notificationOutbox','projectChecklists','checklistItems','documentVersions','documentReviews','uploadGrants','customerUploadGrants','uploadGrantEvents','consentRecords',...QUOTATION_CONFIG_MODULES.map(module=>module.collection)]){db[collection]=db[collection]||sample[collection]||[]}db.solarKits=mergeDemoSolarKits(db.solarKits,sample.solarKits,Number(db.demoMaterialMasterVersion||0)<7);db=mergeDemoQuotationConfigurations(db,sample);db.customerPriceBooks=[];db.invoiceSettings=db.invoiceSettings||sample.invoiceSettings||defaultInvoiceSettings();db.workspace=db.workspace||sample.workspace;db.leads=db.leads.map(lead=>({...lead,stage:normalizeLeadStage(lead.stage)}));db.followups=(db.followups||[]).map(followup=>({...followup,status:normalizeFollowupStatus(followup.status)}));db.surveys=(db.surveys||[]).map(survey=>({...survey,status:normalizeSurveyStatus(survey.status)}));db.payments=(db.payments||[]).map(payment=>({...payment,status:normalizePaymentStatus(payment.status)}));for(const project of db.installations){if(project.status==='Planning')project.status='Material Procurement';else if(project.status==='Material Ordered')project.status='Structure Installation';else if(project.status==='Structure')project.status='Module Installation';else if(project.status==='Panels')project.status='Inverter & Wiring';else if(project.status==='Wiring')project.status='Testing & Commissioning';else if(project.status==='Commissioned')project.status='Subsidy Disbursement'}let demoProjectSequence=0;for(const project of db.installations){const match=String(project.projectNo||project.id||'').match(/^P-(\d+)$/i);if(!project.projectNo){while(db.installations.some(item=>item!==project&&item.projectNo===formatProjectId(demoProjectSequence+1)))demoProjectSequence++;demoProjectSequence=Math.max(demoProjectSequence+1,Number(match?.[1]||0));project.projectNo=formatProjectId(demoProjectSequence);project.sequence=demoProjectSequence}else demoProjectSequence=Math.max(demoProjectSequence,Number(project.sequence)||Number(match?.[1])||0)}if(!db.users.some(u=>['project_manager'].includes(canonicalRole(u.role))))db.users.push({id:'demo-project-manager',name:'Project Manager',email:'project.manager@example.com',role:'project_manager',active:true});if(!db.users.some(u=>canonicalRole(u.role)==='project_executive'))db.users.push(...['Gokul T (Project)','Lakshmi K (Project)','Harish V (Project)'].map((name,i)=>({id:'demo-project-'+(i+1),name,email:'project'+(i+1)+'@example.com',role:'project_executive',active:true})));db.users=db.users.filter(user=>user.role!=='super_admin').map(normalizeUser);if(!db.users.length){db=seed()}db.workspace.activeUserCount=Math.max(num(db.workspace.activeUserCount),db.users.filter(user=>user.active).length);const demoAdmin=db.users.find(user=>user.id==='demo-admin');if(demoAdmin?.name==='Admin')demoAdmin.name='Business Owner';let last=null;try{last=localStorage.getItem(demoUserStorageKey)}catch{};currentUser=normalizeUser(db.users.find(u=>u.id===last)||db.users[0]);saveDemo();showApp()}
function loginError(e){let msg=e?.message||'Unable to sign in.';if(msg.includes('auth/invalid-credential')||msg.includes('auth/wrong-password'))msg='Incorrect email or password.';if(msg.includes('auth/operation-not-allowed'))msg='Google sign-in is not enabled for this Firebase project. Ask the administrator to enable the Google provider.';if(msg.includes('auth/unauthorized-domain'))msg='This website domain is not authorized for Firebase sign-in. Ask the administrator to add it in Firebase Authentication settings.';if(msg.includes('auth/popup-blocked'))msg='The Google sign-in popup was blocked. Allow popups for this site and try again.';if(msg.includes('Missing or insufficient permissions'))msg='You do not have permission for this workspace. Check the user profile and Firestore rules.';$('#login-error').textContent=msg;toast(msg,true)}
async function initFirebase(){
 isDemo=false;$('#login').classList.remove('hidden');const v='13.1.0';const [app,auth,store,storage]=await Promise.all([import(`https://www.gstatic.com/firebasejs/${v}/firebase-app.js`),import(`https://www.gstatic.com/firebasejs/${v}/firebase-auth.js`),import(`https://www.gstatic.com/firebasejs/${v}/firebase-firestore.js`),import(`https://www.gstatic.com/firebasejs/${v}/firebase-storage.js`)]);
 const a=app.initializeApp(window.SOLARCRM_FIREBASE_CONFIG);fb={auth:auth.getAuth(a),store:store.getFirestore(a),authApi:auth,api:store,storage:storage.getStorage(a),storageApi:storage};
 auth.onAuthStateChanged(fb.auth,async u=>{if(!u){currentUser=null;currentPage='dashboard';restoredPageIdentity='';$('#app').classList.add('hidden');$('#public-site').classList.add('hidden');$('#login').classList.remove('hidden');return}try{
   const snap=await store.getDoc(store.doc(fb.store,'users',u.uid));if(!snap.exists()||snap.data().active!==true){await auth.signOut(fb.auth);toast('Account has no active CRM profile. Ask the administrator to add your UID to users.',true);return}
   currentUser=normalizeUser({id:u.uid,uid:u.uid,...snap.data()});if(superAdmin()){await fetchWorkspaces();const savedWorkspace=localStorage.getItem('solardesk-super-admin-workspace'),selected=db.workspaces.find(workspace=>workspace.id===savedWorkspace)||db.workspaces[0];if(selected){db.workspace=selected;currentPage='dashboard';await fetchRecords()}else currentPage='subscription'}else{if(typeof tenantId()!=='string'||!tenantId())throw Error('Your CRM profile is missing its company workspace. Ask the administrator to finish workspace setup.');await fetchRecords()}showApp();
 }catch(e){$('#app').classList.add('hidden');$('#login').classList.remove('hidden');loginError(e);if(e?.code==='permission-denied'||e?.message?.includes('Missing or insufficient permissions'))await auth.signOut(fb.auth)}});
 $('#login-form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target);$('#login-error').textContent='';try{await auth.signInWithEmailAndPassword(fb.auth,String(f.get('email')),String(f.get('password')))}catch(err){$('#login-error').textContent='Sign-in failed. Check your credentials.';loginError(err)}});
 $('#google-login').classList.remove('hidden');
 $('#google-login').addEventListener('click',async()=>{const provider=new auth.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});$('#login-error').textContent='';try{await auth.signInWithPopup(fb.auth,provider)}catch(err){$('#login-error').textContent='Google sign-in failed.';loginError(err)}});
}
async function getAllDocuments(buildQuery){
 const {collection,query,limit,getDocs,startAfter}=fb.api,rows=[];let cursor=null;
 do{
  const clauses=[limit(500)];if(cursor)clauses.push(startAfter(cursor));
  const snapshot=await getDocs(buildQuery(collection,query,clauses));rows.push(...snapshot.docs);cursor=snapshot.docs.at(-1)||null;
  if(snapshot.docs.length<500)break;
 }while(cursor);
 return rows.map(snapshot=>({id:snapshot.id,...snapshot.data()}))
}
async function fetchWorkspaces(){const {collection,query}=fb.api;const rows=await getAllDocuments((collectionFn,queryFn,clauses)=>queryFn(collectionFn(fb.store,'tenantDirectory'),...clauses));db.workspaces=rows.map(({id,name,plan,active,activeUserCount,activeRoleCounts})=>({id,name,plan:normalizePlanId(plan),active,activeUserCount,activeRoleCounts}));db.workspaces.sort((a,b)=>String(a.name||'').localeCompare(String(b.name||'')))}
async function ensureDefaultSolarKits(){
  const canManage=canManageSolarKits();
  if(canManage){
   for(const template of createDefaultSolarKits()){
    if(db.solarKits.some(kit=>kit.defaultTemplateId===template.defaultTemplateId))continue;
    const documentId=`default-${encodeURIComponent(tenantId())}-${template.defaultTemplateId}`,record={...template},data={...record,createdBy:uid(),createdAt:stamp(),tenantId:tenantId()};
    delete data.id;
    await fb.api.setDoc(fb.api.doc(fb.store,'solarKits',documentId),data);
    db.solarKits.push({id:documentId,...data});
   }
 }
  for(let index=0;index<db.solarKits.length;index++){
   const kit=db.solarKits[index],normalized=normalizeSolarKitMaterials(kit);
   if(normalized===kit)continue;
   if(canManage){
    const {id,...data}=normalized;
    await fb.api.updateDoc(fb.api.doc(fb.store,'solarKits',id),data);
   }
   db.solarKits[index]=normalized;
  }
}
async function fetchRecords(){if(isDemo)return;if(superAdmin()&&!tenantId())throw Error('Select a company workspace before loading its data.');const {collection,query,where,doc,getDoc}=fb.api,assigned=!elevated();
 const workspaceSnapshot=await getDoc(doc(fb.store,'workspaces',tenantId()));
 if(!workspaceSnapshot.exists()||!superAdmin()&&workspaceSnapshot.data().active!==true)throw Error('Your company workspace is missing or inactive. Ask the administrator to complete workspace setup.');
 const workspace={id:workspaceSnapshot.id,...workspaceSnapshot.data(),plan:normalizePlanId(workspaceSnapshot.data().plan)};
 if(!PLAN_LIMITS[workspace.plan])throw Error('The company workspace has an invalid subscription tier. Ask the administrator to correct it.');
 db.workspace=workspace;
 const baseCols=['leads','followups','quotations','salesOrders','installations','surveys','catalog','solarKits','history','subsidyClaims','subsidyReceipts','documentationTypes','workflowTemplates','workflowRules','documentTemplates','generationJobs','portalApplications','portalStatusEvents','documentationTasks','projectChecklists','checklistItems','documentVersions','documentReviews','uploadGrants','customerUploadGrants','uploadGrantEvents','consentRecords',...QUOTATION_CONFIG_MODULES.map(module=>module.collection)];
 if(superAdmin()||planHasFeature('installations'))baseCols.push('technicalInstallations');
 if(elevated())baseCols.push('reminderRules');
 const featureCols=Object.keys(TIER_FEATURES).filter(name=>superAdmin()||planHasFeature(name));
 const financeCols=superAdmin()||planHasFeature('payments')?['invoices','creditNotes','paymentMilestones','paymentReceipts','paymentReminders']:[];
 const cols=[...new Set([...baseCols,...featureCols,...financeCols])];
 let datasets=await Promise.all(cols.map(c=>{
  const filters=[where('tenantId','==',tenantId())];
  if(assigned&&!['inventory','catalog','solarKits',...QUOTATION_CONFIG_MODULES.map(module=>module.collection)].includes(c))filters.push(where('assignedTo','==',uid()));
  if(c==='history'&&!superAdmin())filters.push(where('feature','in',workspacePlan().features));
  return getAllDocuments((collectionFn,queryFn,clauses)=>queryFn(collectionFn(fb.store,c),...filters,...clauses))
 }));
 cols.forEach((c,i)=>db[c]=datasets[i]);
 db.materialMaster=(db.materialMaster||[]).map(record=>({
  ...record,
  productCategory:['Solar PV Module','On-grid Inverter','Hybrid Inverter'].includes(record.materialCategory)
   ?(['Budget','Standard','Premium'].includes(record.productCategory)?record.productCategory:'Standard')
   :'Standard'
 }));
 for(const collectionName of ['payments','subsidies','loans','inventory','solarKits','stockMovements','amcs','serviceTickets','invoices','creditNotes','paymentMilestones','paymentReceipts','paymentReminders',...QUOTATION_CONFIG_MODULES.map(module=>module.collection)])if(!cols.includes(collectionName))db[collectionName]=[];
 await ensureDefaultSolarKits();
 db.invoiceSettings=defaultInvoiceSettings();
 if(superAdmin()||canManageFinance()||projectManager()){const settingsSnapshot=await getDoc(doc(fb.store,'invoiceSettings',tenantId()));if(settingsSnapshot.exists())db.invoiceSettings={...defaultInvoiceSettings(),...settingsSnapshot.data()}}
 db.quotations=(db.quotations||[]).map(quote=>({...quote,status:normalizeQuotationStatus(quote.status)}));
 db.leads=db.leads.map(lead=>({...lead,stage:normalizeLeadStage(lead.stage)}));
 db.followups=(db.followups||[]).map(followup=>({...followup,status:normalizeFollowupStatus(followup.status)}));
 db.surveys=(db.surveys||[]).map(survey=>({...survey,status:normalizeSurveyStatus(survey.status)}));
 const userFilters=[where('tenantId','==',tenantId())];
 if(businessManager())db.users=await getAllDocuments((collectionFn,queryFn,clauses)=>queryFn(collectionFn(fb.store,'users'),...userFilters,...clauses));
 else if(salesManager())db.users=[{...currentUser},...await getAllDocuments((collectionFn,queryFn,clauses)=>queryFn(collectionFn(fb.store,'users'),...userFilters,where('role','in',['sales_executive','sales']),...clauses))].map(normalizeUser);
 else if(projectManager())db.users=[{...currentUser},...await getAllDocuments((collectionFn,queryFn,clauses)=>queryFn(collectionFn(fb.store,'users'),...userFilters,where('role','in',['sales_manager','manager','sales_executive','sales','project_executive']),...clauses))].map(normalizeUser);
 if(businessManager())db.users=db.users.map(normalizeUser);
 else db.users=[{...currentUser}];
 await expireOpenQuotations();
 await reconcileAcceptedQuotations();
}
async function createHistory(entry){const item={...entry,tenantId:tenantId(),assignedTo:entry.assignedTo||uid(),feature:({sales:'leads',quotation:'quotations',quotationConfig:'quotations',documentationType:'documentation',workflowTemplate:'documentation',workflowRule:'documentation',documentationTemplate:'documentation',followup:'followups',collection:'payments',invoice:'payments',creditNote:'payments',paymentMilestone:'payments',paymentReceipt:'payments',paymentReminder:'payments',project:'installations',survey:'surveys',subsidy:'subsidies',loan:'loans',inventory:'inventory',amc:'afterSales',serviceTicket:'afterSales'})[entry.recordType],actorId:uid(),actorName:currentUser.name||'Team member',createdAt:stamp()};if(isDemo){item.id='H-'+Date.now().toString(36)+Math.floor(Math.random()*999);db.history.unshift(item);saveDemo();return item.id}const r=await fb.api.addDoc(fb.api.collection(fb.store,'history'),item);return r.id}
function historyValue(field,value){if(value===undefined||value===null||value==='')return '(empty)';if(field==='assignedTo')return personOf(value);if(field==='leadId')return leadOf(value)?.customerName||String(value);if(field==='milestones'&&Array.isArray(value))return value.map(item=>`${item.name}: ${item.status}`).join('; ');if(typeof value==='boolean')return value?'Yes':'No';return String(value)}
function nextQuotationSequence(){return Math.max(0,...(db.quotations||[]).map(quote=>{const match=String(quote.quotationNumber||quote.id||'').match(/^Q-(\d+)$/i);return Math.max(num(quote.sequence),Number(match?.[1]||0))}))+1}
function formatQuotationNumber(sequence){return `Q-${String(sequence).padStart(3,'0')}`}
function quotationReference(quote){return quote?.quotationNumber||quote?.id||'Quotation'}
function projectReference(project){return project?.projectNo||project?.id||'Project'}
async function createProjectRecord(item){
 const initialSequence=nextProjectSequence(db.installations||[])-1;
 if(isDemo){
  let sequence=initialSequence,projectId;
  do{sequence++;projectId=formatProjectId(sequence)}while((db.installations||[]).some(project=>project.id===projectId));
  const project={...item,id:projectId,projectNo:projectId,sequence};
  db.installations.unshift(project);saveDemo();return project
 }
 const {doc,runTransaction}=fb.api,sequenceRef=doc(fb.store,'projectSequences',tenantId());
 let savedProject;
 await runTransaction(fb.store,async transaction=>{
  const sequenceSnapshot=await transaction.get(sequenceRef);
  let sequence=Math.max(sequenceSnapshot.exists()?num(sequenceSnapshot.data().value):0,initialSequence);
  let projectRef,projectSnapshot,projectId;
  do{
   sequence++;
   projectId=formatProjectId(sequence);
   projectRef=doc(fb.store,'installations',projectId);
   projectSnapshot=await transaction.get(projectRef)
  }while(projectSnapshot.exists());
  savedProject={...item,tenantId:tenantId(),projectNo:projectId,sequence};
  const sequenceData={tenantId:tenantId(),value:sequence,latestProjectId:projectId,updatedAt:stamp(),updatedBy:uid()};
  if(sequenceSnapshot.exists())transaction.update(sequenceRef,sequenceData);
  else transaction.set(sequenceRef,sequenceData);
  transaction.set(projectRef,savedProject)
 });
 db.installations=db.installations||[];
 db.installations.unshift({id:savedProject.projectNo,...savedProject});
 return db.installations[0]
}
async function writeRecord(col,item,id){item={...item,tenantId:tenantId()};const recordType=HISTORY_TYPES[col],tracksHistory=Boolean(recordType),previous=tracksHistory?db[col].find(r=>r.id===id):null;let recordId=id;
 if(isDemo){db[col]=db[col]||[];if(id){let i=db[col].findIndex(r=>r.id===id);if(i>=0)db[col][i]={...db[col][i],...item};else throw Error('Record not found')}else if(col==='installations'){const project=await createProjectRecord(item);recordId=project.id;item=project}else{if(col==='quotations'){const sequence=nextQuotationSequence();item={...item,sequence,quotationNumber:formatQuotationNumber(sequence)}}item.id=col.slice(0,1).toUpperCase()+'-'+Date.now().toString(36)+Math.floor(Math.random()*999);db[col].unshift(item);recordId=item.id}if(col!=='installations')saveDemo()}
 else if(id){await fb.api.updateDoc(fb.api.doc(fb.store,col,id),{...item,tenantId:tenantId()});db[col]=db[col]||[];const index=db[col].findIndex(record=>record.id===id);if(index>=0)db[col][index]={...db[col][index],...item}}
 else if(col==='installations'){
  const project=await createProjectRecord(item);recordId=project.id;item=project
 }
 else if(col==='quotations'){
  const {collection,doc,runTransaction}=fb.api,quoteRef=doc(collection(fb.store,col)),sequenceRef=doc(fb.store,'quotationSequences',tenantId());let savedRecord;
  await runTransaction(fb.store,async transaction=>{
   const sequenceSnapshot=await transaction.get(sequenceRef),sequence=sequenceSnapshot.exists()?num(sequenceSnapshot.data().value)+1:1;
   savedRecord={...item,tenantId:tenantId(),sequence,quotationNumber:formatQuotationNumber(sequence)};
   if(sequenceSnapshot.exists())transaction.update(sequenceRef,{value:sequence,latestQuotationId:quoteRef.id,updatedAt:stamp()});
   else transaction.set(sequenceRef,{tenantId:tenantId(),value:sequence,latestQuotationId:quoteRef.id,updatedAt:stamp()});
   transaction.set(quoteRef,savedRecord)
  });
  item=savedRecord;recordId=quoteRef.id;db[col]=db[col]||[];db[col].unshift({id:recordId,...item})
 }
 else{const r=await fb.api.addDoc(fb.api.collection(fb.store,col),{...item,tenantId:tenantId()});recordId=r.id;db[col]=db[col]||[];db[col].unshift({id:r.id,...item})}
 if(tracksHistory){
  const recordIdForHistory=recordId||id,assignedTo=item.assignedTo||previous?.assignedTo;
  const base={recordType,recordId:recordIdForHistory,leadId:col==='leads'?recordIdForHistory:item.leadId||previous?.leadId,assignedTo,comment:''};
  if(!previous)await createHistory({...base,event:'Record created'});
  if(col==='installations'&&previous&&Array.isArray(item.milestones)&&progress(previous)!==progress(item)){
  await createHistory({...base,event:'Progress changed',field:'milestones',fieldLabel:'Project progress',previousValue:`${progress(previous)}% · ${previous.status||'—'}`,newValue:`${progress(item)}% · ${item.status||'—'}`});
  }
  for(const [field,value] of Object.entries(item)){
  if(['id','createdAt','updatedAt','createdBy','tenantId'].includes(field))continue;
  if(col==='installations'&&field==='milestones')continue;
   if(previous&&Object.is(previous[field],value))continue;
   const label=HISTORY_FIELD_LABELS[field]||field.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,c=>c.toUpperCase());
   await createHistory({...base,event:previous?'Field changed':'Field set',field,fieldLabel:label,previousValue:historyValue(field,previous?.[field]),newValue:historyValue(field,value)});
  }
 }
 if(col==='loans')await syncLeadStatus(item.leadId||previous?.leadId);
 return recordId;
}
async function syncCatalogFromInventory(product){const item={name:product.name,category:product.category,brand:product.brand||'',solarCapacityKw:num(product.solarCapacityKw),panelCapacityWp:num(product.panelCapacityWp),panelClassification:product.panelClassification||'',unit:product.unit||'piece',quantityPerSystem:num(product.quantityPerSystem),priceSlabs:Array.isArray(product.priceSlabs)?product.priceSlabs:[],unitRate:num(product.unitRate),gstRate:num(product.gstRate),tenantId:tenantId(),inventoryId:product.id};if(isDemo){const index=db.catalog.findIndex(row=>row.inventoryId===product.id||row.id===product.id);if(index>=0)db.catalog[index]={...db.catalog[index],...item};else db.catalog.push({id:product.id,...item});saveDemo();return}await fb.api.setDoc(fb.api.doc(fb.store,'catalog',product.id),item,{merge:true})}
async function upsertUser(profile,id){
 const team=currentPage==='salesTeam'?'sales':'project',roles=superAdmin()?['business_owner','sales_manager','sales_executive','project_manager','project_executive']:teamRoles(team),expected=memberRole(team),existing=db.users.find(x=>x.id===id);
 if(!canManageTeam(team)||!roles.includes(profile.role)||(!businessManager()&&profile.role!==expected)||(!businessManager()&&existing&&existing.role!==expected)||existing&&!roles.includes(existing.role))throw Error('You do not have permission to manage this team member.');
 const planLimitError=userPlanLimitError(existing,profile);if(planLimitError)throw Error(planLimitError);
 if(isDemo){
  const i=db.users.findIndex(x=>x.id===id),saved=i>=0?db.users[i]:null,wasActive=saved?.active===true;
  const seatLimitDeactivated=saved&&wasActive===(profile.active===true)?saved.seatLimitDeactivated===true:false,updatedProfile={...profile,seatLimitDeactivated};
  if(profile.active&&!wasActive)db.workspace.activeUserCount++;else if(!profile.active&&wasActive)db.workspace.activeUserCount--;
  if(i>=0)db.users[i]={...saved,...updatedProfile};else db.users.push({id,...updatedProfile,tenantId:tenantId()});
  saveDemo()
 }else{
  const {doc,runTransaction}=fb.api,userRef=doc(fb.store,'users',id),workspaceRef=doc(fb.store,'workspaces',tenantId()),directoryRef=doc(fb.store,'tenantDirectory',tenantId()),seatChangeRef=doc(fb.store,'workspaces',tenantId(),'internal','seatChange');
  await runTransaction(fb.store,async transaction=>{
   const [userSnapshot,workspaceSnapshot]=await Promise.all([transaction.get(userRef),transaction.get(workspaceRef)]);
   if(!workspaceSnapshot.exists())throw Error('Company workspace was not found.');
   const saved=userSnapshot.exists()?userSnapshot.data():null,wasActive=saved?.active===true,willBeActive=profile.active===true,plan=PLAN_LIMITS[normalizePlanId(workspaceSnapshot.data().plan)],workspace=workspaceSnapshot.data(),oldRole=canonicalRole(saved?.role||profile.role),newRole=canonicalRole(profile.role),counts={...workspace.activeRoleCounts};
   if(!workspace.activeRoleCounts||!plan)throw Error('Subscription role limits are not initialized for this workspace. Run the tenant migration before managing users.');
   const roleChanged=wasActive&&willBeActive&&oldRole!==newRole,seatChanged=wasActive!==willBeActive,nextCount=num(workspace.activeUserCount)+(willBeActive&&!wasActive?1:!willBeActive&&wasActive?-1:0);
   if(seatChanged||roleChanged){
    if(wasActive)counts[oldRole]=Math.max(0,num(counts[oldRole])-1);
    if(willBeActive)counts[newRole]=num(counts[newRole])+1;
    if(willBeActive&&num(counts[newRole])>planRoleLimit(newRole,plan))throw Error(planRoleLimit(newRole,plan)===0?`${plan.name} does not include ${roleLabel(newRole)} accounts.`:`${plan.name} allows up to ${planRoleLimit(newRole,plan)} ${roleLabel(newRole)}${planRoleLimit(newRole,plan)===1?'':'s'}.`);
    const updatedAt=stamp(),action=roleChanged?'change-role':willBeActive?'activate':'deactivate';transaction.update(workspaceRef,{activeUserCount:nextCount,activeRoleCounts:counts,updatedAt});transaction.update(directoryRef,{activeUserCount:nextCount,activeRoleCounts:counts,updatedAt});transaction.set(seatChangeRef,{userId:id,action,updatedAt})
   }
   const seatLimitDeactivated=saved&&wasActive===willBeActive?saved.seatLimitDeactivated===true:false;
   transaction.set(userRef,{...profile,seatLimitDeactivated,tenantId:tenantId()},{merge:true})
  })
 }
}
async function setWorkspaceUserSeatAccess(workspaceId,userId,active,seatLimitDeactivated){
 const {doc,runTransaction}=fb.api,userRef=doc(fb.store,'users',userId),workspaceRef=doc(fb.store,'workspaces',workspaceId),directoryRef=doc(fb.store,'tenantDirectory',workspaceId),seatChangeRef=doc(fb.store,'workspaces',workspaceId,'internal','seatChange');
 return runTransaction(fb.store,async transaction=>{
  const [userSnapshot,workspaceSnapshot]=await Promise.all([transaction.get(userRef),transaction.get(workspaceRef)]);
  if(!userSnapshot.exists())throw Error(`User ${userId} no longer exists.`);
  if(!workspaceSnapshot.exists())throw Error('Company workspace was not found.');
  const user=userSnapshot.data();
  if(user.tenantId!==workspaceId)throw Error(`User ${userId} is not part of this company workspace.`);
  const wasActive=user.active===true;
  if(wasActive===active){if((user.seatLimitDeactivated===true)!==seatLimitDeactivated)transaction.update(userRef,{seatLimitDeactivated});return false}
  const workspace=workspaceSnapshot.data(),plan=PLAN_LIMITS[normalizePlanId(workspace.plan)],counts={...workspace.activeRoleCounts},role=canonicalRole(user.role);
  if(!workspace.activeRoleCounts||!plan)throw Error('Subscription role limits are not initialized for this workspace. Run the tenant migration before managing users.');
  const countBefore=num(workspace.activeUserCount),countAfter=countBefore+(active?1:-1),roleCount=num(counts[role])+(active?1:-1);
  if(active&&roleCount>planRoleLimit(role,plan))throw Error(`${plan.name} has no available ${roleLabel(role)} role slots.`);
  counts[role]=roleCount;
  const updatedAt=stamp();
  transaction.update(workspaceRef,{activeUserCount:countAfter,activeRoleCounts:counts,updatedAt});
  transaction.update(directoryRef,{activeUserCount:countAfter,activeRoleCounts:counts,updatedAt});
  transaction.set(seatChangeRef,{userId,action:active?'activate':'deactivate',updatedAt});
  transaction.update(userRef,{active,seatLimitDeactivated});
  return true
 })
}
async function reconcileWorkspacePlan(workspaceId,planId){
 const plan=PLAN_LIMITS[planId];if(!plan)throw Error('Select a valid subscription tier.');
 const {doc,where,collection,query,writeBatch}=fb.api,updatedAt=stamp(),workspaceRef=doc(fb.store,'workspaces',workspaceId),directoryRef=doc(fb.store,'tenantDirectory',workspaceId),batch=writeBatch(fb.store);
 batch.update(workspaceRef,{plan:planId,updatedAt});batch.update(directoryRef,{plan:planId,updatedAt});await batch.commit();
 const users=await getAllDocuments((collectionFn,queryFn,clauses)=>queryFn(collectionFn(fb.store,'users'),where('tenantId','==',workspaceId),...clauses)),eligible=users.filter(user=>user.role!=='super_admin'),priority=user=>['business_owner','admin'].includes(user.role)?0:user.id===uid()?1:2,activeUsers=eligible.filter(user=>user.active===true).sort((a,b)=>priority(a)-priority(b)),toDeactivate=Object.keys(plan.roleCaps).flatMap(role=>activeUsers.filter(user=>canonicalRole(user.role)===role).slice(planRoleLimit(role,plan)));
 let deactivatedCount=0,activatedCount=0;
 for(const user of toDeactivate)if(await setWorkspaceUserSeatAccess(workspaceId,user.id,false,true)){deactivatedCount++;user.active=false}
 const activeCounts=Object.fromEntries(Object.keys(plan.roleCaps).map(role=>[role,activeRoleCount(role,eligible)])),toActivate=eligible.filter(user=>user.active!==true&&user.seatLimitDeactivated!==false).sort((a,b)=>priority(a)-priority(b));
 for(const user of toActivate){const role=canonicalRole(user.role);if((activeCounts[role]||0)<planRoleLimit(role,plan)&&await setWorkspaceUserSeatAccess(workspaceId,user.id,true,false)){activatedCount++;activeCounts[role]++;user.active=true}}
 return {activatedCount,deactivatedCount}
}
async function refresh(){if(!isDemo){if(superAdmin())await fetchWorkspaces();await fetchRecords()}if(db.workspace)$('#workspace-plan-label').textContent=`${workspacePlan().name} · ${planSeatUsageLabel(num(db.workspace.activeUserCount))}`;render()}
function backfillDemoPaymentMilestones(){
 if(!isDemo)return;
 db.paymentMilestones=db.paymentMilestones||[];
 const existingIds=new Set(db.paymentMilestones.map(item=>item.id)),missing=demoPaymentMilestones(db.quotations||[],db.salesOrders||[],db.installations||[],db.invoiceSettings||defaultInvoiceSettings()).filter(item=>!existingIds.has(item.id));
 if(missing.length){db.paymentMilestones.push(...missing);saveDemo()}
}
function showApp(){
 backfillDemoPaymentMilestones();
 restoreCurrentPage();
 const name=currentUser?.name||'Team member',initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(part=>part[0].toUpperCase()).join('')||'U';
 $('#public-site').classList.add('hidden');$('#login').classList.add('hidden');$app.classList.remove('hidden');$('#company-name').textContent=companyName();$('#workspace-plan-label').textContent=db.workspace?`${workspacePlan().name} · ${planSeatUsageLabel(num(db.workspace.activeUserCount))}`:superAdmin()?`${db.workspaces.length} companies`:'Company workspace';const switcher=$('#super-admin-workspace');switcher.classList.toggle('hidden',!superAdmin()||!db.workspaces.length);switcher.innerHTML=db.workspaces.map(workspace=>`<option value="${esc(workspace.id)}" ${workspace.id===db.workspace?.id?'selected':''}>${esc(workspace.name||workspace.id)}${workspace.active?'':' (suspended)'}</option>`).join('');switcher.value=db.workspace?.id||'';$('#side-name').textContent=name;$('#side-role').textContent=roleLabel(currentUser.role);$('#side-avatar').textContent=initials[0];$('#top-avatar-initials').textContent=initials;$('#top-profile-name').textContent=name;$('#top-avatar').setAttribute('aria-label',`Open profile for ${name}`);$('#mode-indicator').textContent=isDemo?'Demo mode':'Live workspace';$('.live-pill').classList.toggle('hidden',isDemo);$('#footer-mode').textContent=isDemo?'Demo workspace':'Connected to Firebase';$('#demo-banner').classList.toggle('hidden',!isDemo);const planChooser=$('#demo-plan-chooser');planChooser.classList.toggle('hidden',!isDemo);planChooser.innerHTML=isDemo?renderDemoPlanChooser():'';render()
 persistCurrentPage();
}
async function selectSuperAdminWorkspace(workspaceId){if(!superAdmin())return;const workspace=db.workspaces.find(item=>item.id===workspaceId);if(!workspace)return;const previous=db.workspace;let seatChanges={activatedCount:0,deactivatedCount:0};db.workspace=workspace;try{if(isDemo){for(const collection of ['leads','followups','quotations','salesOrders','installations','payments','surveys','subsidies','loans','inventory','catalog','solarKits',...QUOTATION_CONFIG_MODULES.map(module=>module.collection),'stockMovements','amcs','serviceTickets','history'])db[collection]=(db[collection]||[]).map(record=>({...record,tenantId:workspace.id}));db.users=db.users.map(user=>user.role==='super_admin'?user:{...user,tenantId:workspace.id});seatChanges=applyDemoPlan(workspace.plan)}else{await fetchRecords();localStorage.setItem('solardesk-super-admin-workspace',workspace.id)}currentPage='dashboard';showApp();return seatChanges}catch(error){db.workspace=previous;showApp();loginError(error);return null}}
const visible=rows=>elevated()?rows:rows.filter(r=>r.shared===true||r.assignedTo===uid());
const defaultRecordAssignee=()=>superAdmin()?db.users.find(user=>user.active&&['sales_executive','sales_manager'].includes(user.role))?.id||uid():uid();
function leadOf(id){return db.leads.find(x=>x.id===id)}function personOf(id){return db.users.find(x=>x.id===id)?.name||'Unassigned'}
function phoneLink(phone){const number=String(phone||'').trim(),tel=number.replace(/[^\d+]/g,'').replace(/(?!^)\+/g,'');return number&&/\d/.test(tel)?`<a class="phone-link" href="tel:${esc(tel)}" aria-label="Call ${esc(number)}">${esc(number)}</a>`:esc(number||'—')}
function tag(s){const colors={New:'blue',Contacted:'purple','Followup Scheduled':'blue','Followup Completed':'teal','Followup Negotiation':'amber','Site Survey Scheduled':'blue','Site Survey Completed':'teal','Quotation Draft':'gray','Quotation Sent':'purple','LoanProcess InProgress':'amber','LoanProcess Completed':'teal',Negotiation:'amber',Won:'teal',Lost:'red',Junk:'gray',Accepted:'teal',Sent:'blue',Viewed:'blue','Pending Approval':'amber',Approved:'teal','Under Negotiation':'amber','Revision Requested':'amber','Advance Pending':'amber','Converted to Project':'teal',Cancelled:'gray',Draft:'gray',Rejected:'red',Revised:'amber',Completed:'teal',Pending:'amber',Received:'teal',Handover:'teal','Material Procurement':'gray','Structure Installation':'amber','Module Installation':'blue','Inverter & Wiring':'purple','Testing & Commissioning':'blue','DISCOM Inspection':'amber','Net Meter Installation':'purple','Subsidy Disbursement':'teal','In Progress':'blue','Open':'amber','Resolved':'teal','Closed':'gray','Low stock':'red','In stock':'teal',Disbursed:'teal',Sanctioned:'teal',Active:'teal',Expired:'red'};return `<span class="tag ${colors[s]||'gray'}">${esc(s)}</span>`}
function userChip(id){let n=personOf(id);return `<span class="pill-user"><i>${esc(n.slice(0,1))}</i>${esc(n)}</span>`}
function amountOf(l){return db.quotations.filter(q=>q.leadId===l.id).reduce((m,q)=>Math.max(m,num(q.price)),0)}
function displayCard(label,value,desc,icon,color){return `<div class="stat-card"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-icon ${color}">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-desc">${desc}</div></div>`}
function empty(msg='No records found yet'){return `<div class="empty"><span class="empty-symbol">☀</span>${esc(msg)}</div>`}
let tableRenderIndex=0;
function table(headers,body){
 const key=`${currentPage}-${tableRenderIndex++}`,rows=String(body||'').match(/<tr\b[\s\S]*?<\/tr>/g)||[],pageCount=Math.ceil(rows.length/DATA_PAGE_SIZE),page=Math.min(tablePages[key]||0,Math.max(0,pageCount-1));tablePages[key]=page;
 const start=page*DATA_PAGE_SIZE,pageRows=rows.slice(start,start+DATA_PAGE_SIZE).join(''),contents=rows.length?pageRows:`<tr><td colspan="${headers.length}">${empty()}</td></tr>`;
 const controls=pageCount>1?`<div class="pagination" aria-label="${esc(key)} pages"><span>Showing ${start+1}–${Math.min(start+DATA_PAGE_SIZE,rows.length)} of ${rows.length}</span><div><button class="btn subtle" type="button" data-table-page="${esc(key)}" data-page-number="${page-1}" ${page===0?'disabled':''}>Previous</button><span>Page ${page+1} of ${pageCount}</span><button class="btn subtle" type="button" data-table-page="${esc(key)}" data-page-number="${page+1}" ${page>=pageCount-1?'disabled':''}>Next</button></div></div>`:'';
 return `<div class="table-scroll"><table class="table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${contents}</tbody></table></div>${controls}`
}
function pageHead(){
 const page=currentPage==='installations'&&technicalProjectId?PAGES.technicalInstallation:PAGES[currentPage],action=$('#main-action'),exportB=$('#export-btn');
 $('#app').classList.remove('dashboard-mode');$('#current-page').textContent=page[0];$('#page-eyebrow').textContent=page[1];$('#page-title').innerHTML=currentPage==='dashboard'?`Good day, <span>${esc((currentUser.name||'Owner').split(' ')[0])}</span> 👋`:esc(page[0]);$('#page-subtitle').textContent=currentPage==='salesTeam'&&canViewTeam('sales')&&!canManageTeam('sales')?'Read-only sales team roster. Contact an authorized manager to update access.':page[2];
 action.classList.remove('hidden');exportB.classList.toggle('hidden',!['dashboard','leads'].includes(currentPage));$('#lead-template-btn').classList.toggle('hidden',currentPage!=='leads');$('#lead-import-btn').classList.toggle('hidden',currentPage!=='leads');
 const captions={dashboard:'+ New Lead',leads:'+ New Lead',followups:'+ Add Follow-up',surveys:'+ New Survey',quotations:'+ New Quotation',installations:'+ New Project',subsidies:'+ Track Subsidy',invoices:'+ New Invoice',payments:'+ Record Payment',loans:'+ Track Loan',inventory:'+ Add Product',afterSales:'+ Add AMC',salesTeam:'+ Add Sales Team Member',projectTeam:'+ Add Project Team Member'};
 action.textContent=captions[currentPage]||'';const teamHasNoPlanSlots=['salesTeam','projectTeam'].includes(currentPage)&&!teamHasAvailableRole(currentPage==='salesTeam'?'sales':'project');action.classList.toggle('hidden',currentPage==='technicalInstallation'||Boolean(technicalProjectId)||currentPage==='profile'||currentPage==='reports'||currentPage==='quotationPreview'||currentPage==='bomTemplates'||(currentPage==='invoices'&&!canManageFinance())||(currentPage==='inventory'&&!canManageInventory())||currentPage==='subscription'||(currentPage==='salesTeam'&&!canManageTeam('sales'))||(currentPage==='projectTeam'&&!canManageTeam('project'))||teamHasNoPlanSlots||!featurePageAllowed(currentPage));$('#nav-leads').textContent=db.leads.length;
 document.querySelectorAll('.nav-item').forEach(button=>{button.classList.toggle('active',button.dataset.page===currentPage);if(button.dataset.page)button.classList.toggle('hidden',!featurePageAllowed(button.dataset.page))});
 const salesTeamVisible=canViewTeam('sales'),projectTeamVisible=canViewTeam('project'),teamManagementVisible=salesTeamVisible||projectTeamVisible;
 $('.nav-caption-bottom').classList.toggle('hidden',!teamManagementVisible);$('#team-link').classList.toggle('hidden',!salesTeamVisible);$('#project-team-link').classList.toggle('hidden',!projectTeamVisible)
}
function render(){if(!currentUser)return;if(!featurePageAllowed(currentPage)){const blockedPage=currentPage;currentPage=superAdmin()?'subscription':'dashboard';toast(superAdmin()?'Super Admin access is limited to subscriptions and profile.':blockedPage==='subscription'?`${PAGES[blockedPage][0]} is available only to a Super Admin.`:blockedPage==='salesTeam'||blockedPage==='projectTeam'?'You do not have permission to manage this team.':`${workspacePlan().name} does not include ${PAGES[blockedPage]?.[0]||'this feature'}.`,true)}pageHead();tableRenderIndex=0;const renderers={dashboard:renderDashboard,leads:()=>leadImportRows?renderLeadImportPreview():renderLeads(),followups:renderFollowups,surveys:()=>renderFeaturePage('surveys'),quotations:renderQuotes,quotationPreview:renderQuotationPreview,bomTemplates:renderBomTemplatesPage,quotationConfig:renderQuotationConfiguration,documentation:renderDocumentationConfiguration,documentationTasks:renderDocumentationTasks,installations:renderInstallations,subsidies:renderSubsidyPortfolio,invoices:renderInvoices,payments:renderPayments,loans:()=>renderFeaturePage('loans'),inventory:()=>renderFeaturePage('inventory'),reports:renderReports,afterSales:()=>renderFeaturePage('afterSales'),salesTeam:()=>renderTeam('sales'),projectTeam:()=>renderTeam('project'),profile:renderProfile,subscription:()=>superAdmin()?renderGlobalSubscriptions():renderSubscription()};let markup=renderers[currentPage]();if(currentPage==='subscription'&&!superAdmin()){markup=markup.replace('<h3>Solar Company Name —',`<h3>${esc(companyName())} —`);if(businessManager())markup=markup.replace(/<li>Create the owner's <code>users\/\{uid\}<\/code>[\s\S]*?<\/li>/,'<li>Create the initial owner profile in Firebase Console, then run the documented tenant data migration before deploying Firestore rules.</li>')}$('#page-content').innerHTML=markup;bindFilters()}

function renderDocumentationTasks(){
 const accessibleProjects=visible(db.installations||[]),tasks=deriveDocumentationTasks({
  projects:accessibleProjects,checklists:db.projectChecklists||[],checklistItems:db.checklistItems||[],
  portalApplications:db.portalApplications||[],subsidyClaims:db.subsidyClaims||[],
  existingTasks:db.documentationTasks||[],now:new Date()
 }).filter(task=>elevated()||task.ownerId===uid());
 const selected=matching(tasks,task=>[task.title,task.taskKind,task.projectId,leadOf((db.installations||[]).find(project=>project.id===task.projectId)?.leadId)?.customerName||'',personOf(task.ownerId)].join(' '));
 const rows=selected.map(task=>{
  const project=(db.installations||[]).find(item=>item.id===task.projectId);
  const canEdit=elevated()||task.ownerId===uid();
  return `<tr><td><strong>${esc(leadOf(project?.leadId)?.customerName||'Project')}</strong><small>${esc(project?.id||task.projectId)}</small></td><td>${esc(task.title)}</td><td>${esc(personOf(task.ownerId)||'Unassigned')}</td><td>${tag(task.priority)}</td><td>${task.dueAt?dateLabel(task.dueAt):'No due date'}${task.snoozedUntil?`<small>Snoozed until ${dateLabel(task.snoozedUntil)}</small>`:''}</td><td>${tag(task.status)}</td><td>${canEdit?`<button class="cell-action" data-manage-documentation-task="${esc(task.id)}">Manage</button>`:'—'}${project?`<button class="cell-action" data-open-task-project="${esc(project.id)}">Project</button>`:''}</td></tr>`;
 }).join('');
 const reminderPreview=window.__documentationReminderPreview||[];
 const reminderRows=reminderPreview.map(item=>`<tr><td>${esc(item.recipient)}</td><td>${esc(item.taskId)}</td><td>${dateLabel(item.scheduledAt)}</td><td>${tag(item.deliveryStatus)}</td></tr>`).join('');
 return `<div class="panel"><div class="table-top"><div><div class="panel-title">My documentation tasks <span class="muted-small">(${selected.length})</span></div><div class="panel-subtitle">Tasks reflect outstanding source records. Snoozing only delays reminders and never changes readiness or deadlines.</div></div>${filterBar('Search project, owner or task...', ['OPEN','IN_PROGRESS','SNOOZED','RESOLVED'])}</div>${table(['Project / customer','Action','Owner','Priority','Due','Status','Actions'],rows||'<tr><td colspan="7">No documentation tasks require attention.</td></tr>')}<div class="panel-head"><div><div class="panel-title">Reminder rules</div><div class="panel-subtitle">In-app preview only. A scheduled job and delivery provider are not deployed.</div></div>${businessManager()?'<button class="btn subtle" type="button" data-new-reminder-rule>+ Add in-app rule</button>':''}<button class="btn subtle" type="button" data-preview-documentation-reminders>Preview due reminders</button><button class="btn subtle" type="button" data-export-documentation-tasks>Export summary CSV</button></div><div class="info-note">No email, SMS or WhatsApp messages are sent. Reminder previews are deduplicated and are not an active scheduler/outbox worker.</div>${table(['Recipient','Task','Preview date','Delivery'],reminderRows||'<tr><td colspan="4">No reminder preview generated.</td></tr>')}</div>`;
}
async function syncDocumentationTaskRecords(){
 const tasks=deriveDocumentationTasks({
  projects:visible(db.installations||[]),checklists:db.projectChecklists||[],checklistItems:db.checklistItems||[],
  portalApplications:db.portalApplications||[],subsidyClaims:db.subsidyClaims||[],
  existingTasks:db.documentationTasks||[],now:new Date()
 });
 for(const task of tasks){
  const existing=(db.documentationTasks||[]).find(item=>item.stableKey===task.stableKey);
  if(existing){
   if(existing.status!==task.status||existing.resolvedAt!==task.resolvedAt){
    await writeRecord('documentationTasks',{...existing,status:task.status,resolvedAt:task.resolvedAt,updatedAt:stamp()},existing.id);
   }
  }else{
   const {id,...record}=task;
   await writeRecord('documentationTasks',record,'');
  }
 }
}
function openDocumentationTask(task){
 const ownerOptions=(db.users||[]).filter(user=>user.active&&user.role!=='super_admin').map(user=>({id:user.id,name:user.name}));
 const snoozeValue=task.snoozedUntil?new Date(task.snoozedUntil).toLocaleString('sv-SE').replace(' ','T').slice(0,16):'';
 openModal('Manage documentation task','Task ownership and snooze do not change document status, project readiness or the underlying due date.',`
 ${elevated()?select('ownerId','Assigned owner',ownerOptions,task.ownerId||'',false):''}
 ${elevated()?input('dueAt','Task due date',String(task.dueAt||'').slice(0,10),'date'):''}
 ${select('status','Task status',[{id:'OPEN',name:'Open'},{id:'IN_PROGRESS',name:'In progress'},{id:'SNOOZED',name:'Snoozed'},{id:'RESOLVED',name:'Resolved'}],task.status||'OPEN')}
 ${input('snoozedUntil','Snooze reminders until',snoozeValue,'datetime-local')}
 `,async values=>{
  let updated={...task};
 if(elevated()&&values.ownerId&&values.ownerId!==task.ownerId)updated=updateDocumentationTask(updated,'ASSIGN',{ownerId:values.ownerId,actorId:uid()});
 if(elevated()&&values.dueAt&&values.dueAt!==String(task.dueAt||'').slice(0,10))updated=updateDocumentationTask(updated,'SET_DUE_DATE',{dueAt:values.dueAt,actorId:uid()});
 if(values.status==='SNOOZED'){
  if(!values.snoozedUntil)throw Error('Choose when reminders should resume.');
  updated=updateDocumentationTask(updated,'SNOOZE',{snoozedUntil:new Date(values.snoozedUntil).toISOString(),actorId:uid()});
 }
 else if(values.status!==task.status)updated=updateDocumentationTask(updated,'SET_STATUS',{status:values.status,actorId:uid()});
  const existing=(db.documentationTasks||[]).find(item=>item.stableKey===task.stableKey);
  if(existing)await writeRecord('documentationTasks',{...existing,...updated,updatedAt:stamp(),updatedBy:uid()},existing.id);
  else{const {id,...record}=updated;await writeRecord('documentationTasks',{...record,createdBy:uid(),updatedBy:uid()},'')}
  await syncDocumentationTaskRecords();
  render();
 });
}
function openReminderRule(){
 if(!businessManager()){toast('Only a Business Owner can configure reminder rules.',true);return}
 const taskKinds=['UPLOAD_DOCUMENT','REVERIFY_DOCUMENT','PORTAL_ACTION','STALE_PORTAL_UPDATE','SUBSIDY_ACTION'];
 openModal('Create in-app reminder rule','Rules only create a local preview; there is no scheduled job or external message delivery.',`
 ${input('name','Rule name','','text',true)}
 ${select('triggerCode','Task trigger',taskKinds,'UPLOAD_DOCUMENT')}
 ${select('recipientRole','Recipient',['OWNER','MANAGERS'],'OWNER')}
 ${input('leadDays','Days before due date',2,'number',true,'min="0" max="30"')}
 ${input('repeatDays','Repeat interval after due date',3,'number',true,'min="1" max="30"')}
 ${select('enabled','Enabled',[{id:'true',name:'Enabled'},{id:'false',name:'Disabled'}],'true')}
 `,async values=>{
  const record={tenantId:tenantId(),name:values.name.trim(),triggerCode:values.triggerCode,recipientRole:values.recipientRole,leadDays:num(values.leadDays),repeatDays:num(values.repeatDays),channel:'IN_APP',enabled:values.enabled==='true',assignedTo:uid(),createdAt:stamp(),createdBy:uid(),updatedAt:stamp(),updatedBy:uid()};
  if(!record.name)throw Error('Rule name is required.');
  await writeRecord('reminderRules',record,'');
  render();
 });
}
function renderDashboard(){
 const leads=visible(db.leads),followups=visible(db.followups),quotes=visible(db.quotations),won=leads.filter(l=>l.stage==='Won');
 const pipeline=leads.filter(l=>!['Won','Lost','Junk'].includes(l.stage)),pipelineValue=pipeline.reduce((sum,lead)=>sum+amountOf(lead),0);
 const month=new Date().toISOString().slice(0,7),wonMonth=won.filter(lead=>(lead.updatedAt||lead.createdAt||'').slice(0,7)===month);
 const due=followups.filter(f=>normalizeFollowupStatus(f.status)==='Scheduled'&&f.dueDate<=today());
 const stuckSubsidies=planHasFeature('subsidies')?visible(db.subsidies).filter(x=>!['Disbursed','Rejected'].includes(x.status)&&x.applicationDate&&Date.now()-new Date(x.applicationDate+'T00:00:00').getTime()>45*86400000):[];
 const documentationMetrics=deriveDocumentationMetrics({
  projects:visible(db.installations||[]),
  checklists:db.projectChecklists||[],
  checklistItems:db.checklistItems||[],
  portalApplications:db.portalApplications||[],
  subsidyClaims:db.subsidyClaims||[]
 });
 const renewalAlerts=planHasFeature('afterSales')?visible(db.amcs).filter(x=>x.status==='Active'&&x.expiryDate&&x.expiryDate<=isoOffset(30)):[];
 const openTickets=planHasFeature('afterSales')?visible(db.serviceTickets).filter(x=>!['Resolved','Closed'].includes(x.status)):[];
 const phase=STAGES.map((name,index)=>({name,count:leads.filter(lead=>lead.stage===name).length,color:['#4999d8','#a18adc','#68aec8','#e7b15d','#745db5','#ed955a','#159c85','#d65c61','#8357e8','#ed955a','#3bbd83','#ef625b','#9aa8b6'][index]}));
 const max=Math.max(1,...phase.map(stage=>stage.count));
 const latest=[...leads].sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||'')).slice(0,6);
 const sales=elevated()?db.users.filter(user=>user.active&&['sales_executive','sales_manager'].includes(user.role)).map(user=>({name:user.name,won:won.filter(lead=>lead.assignedTo===user.id).length,value:won.filter(lead=>lead.assignedTo===user.id).reduce((sum,lead)=>sum+amountOf(lead),0)})).sort((a,b)=>b.value-a.value).slice(0,6):[{name:currentUser.name,won:won.length,value:won.reduce((sum,lead)=>sum+amountOf(lead),0)}];
 const best=Math.max(1,...sales.map(person=>person.value));
 const buckets=[
  {name:'New',count:leads.filter(lead=>lead.stage==='New').length,color:'#2583e8'},
  {name:'Contacted',count:leads.filter(lead=>lead.stage==='Contacted').length,color:'#f2b51b'},
  {name:'Followup Scheduled',count:leads.filter(lead=>lead.stage==='Followup Scheduled').length,color:'#68aec8'},
  {name:'Followup Completed',count:leads.filter(lead=>lead.stage==='Followup Completed').length,color:'#159c85'},
  {name:'Site Survey Scheduled',count:leads.filter(lead=>lead.stage==='Site Survey Scheduled').length,color:'#68aec8'},
  {name:'Site Survey Completed',count:leads.filter(lead=>lead.stage==='Site Survey Completed').length,color:'#159c85'},
  {name:'Quotation Draft',count:leads.filter(lead=>lead.stage==='Quotation Draft').length,color:'#9aa8b6'},
  {name:'Quotation Sent',count:leads.filter(lead=>lead.stage==='Quotation Sent').length,color:'#8357e8'},
  {name:'Negotiation',count:leads.filter(lead=>lead.stage==='Negotiation').length,color:'#ed955a'},
  {name:'Followup Negotiation',count:leads.filter(lead=>lead.stage==='Followup Negotiation').length,color:'#ed955a'},
  {name:'LoanProcess InProgress',count:leads.filter(lead=>lead.stage==='LoanProcess InProgress').length,color:'#745db5'},
  {name:'LoanProcess Completed',count:leads.filter(lead=>lead.stage==='LoanProcess Completed').length,color:'#159c85'},
  {name:'Won',count:won.length,color:'#3bbd83'},
  {name:'Lost',count:leads.filter(lead=>lead.stage==='Lost').length,color:'#ef625b'},
  {name:'Junk',count:leads.filter(lead=>lead.stage==='Junk').length,color:'#9aa8b6'}
 ],leadTotal=buckets.reduce((sum,bucket)=>sum+bucket.count,0);
 let angle=0;const segments=buckets.map(bucket=>{const start=angle;angle+=leadTotal?bucket.count/leadTotal*360:0;return `${bucket.color} ${start}deg ${angle}deg`}).join(', ');
 const statusPanel=`<section class="panel pad dashboard-status dashboard-legacy-status"><div class="panel-title">Lead Status</div><div class="panel-subtitle">Current sales pipeline</div><div class="dashboard-status-content"><div class="dashboard-donut" role="img" aria-label="${leadTotal} total leads by sales stage" style="background:conic-gradient(${leadTotal?segments:'#e9eef4'})"><div><strong>${leadTotal}</strong><span>Total Leads</span></div></div><ul class="dashboard-legend">${buckets.map(bucket=>`<li><span class="dashboard-legend-dot" style="background:${bucket.color}"></span><span>${bucket.name}</span><strong>${bucket.count}</strong></li>`).join('')}</ul></div></section>`;
 const teamPanel=`<div class="panel pad"><div class="panel-title">Team performance</div><div class="panel-subtitle">Deals won · cumulative quotation value</div><div class="team-bars" style="margin-top:26px">${sales.length?sales.map(person=>`<div class="team-bar"><span>${esc(person.name.split(' ')[0])} <small>(${person.won})</small></span><span class="track"><span class="fill" style="display:block;width:${person.value/best*100}%"></span></span><b>${money(person.value)}</b></div>`).join(''):empty('No team data to show.')}</div><p class="privacy">Values reflect quotations entered in this portal, not accounting invoices.</p></div>`;
 const financeInvoices=visible(db.invoices||[]).filter(invoice=>['Issued','Partially Paid','Overdue'].includes(invoiceStatus(invoice))),financeOverdue=financeInvoices.filter(invoice=>invoiceStatus(invoice)==='Overdue'),reminderWindow=num(db.invoiceSettings?.reminderOffsets?.[0]??3),remindersDue=financeInvoices.filter(invoice=>invoice.dueDate&&invoice.dueDate<=isoOffset(reminderWindow));
 const financeSummary=planHasFeature('payments')?`<div class="stat-grid">${displayCard('Total invoiced',money(financeInvoices.reduce((sum,invoice)=>sum+num(invoice.totalAmount),0)),'Issued financial documents','₹','blue')}${displayCard('Payments received',money(visible(db.payments).filter(payment=>['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)),0)),'Confirmed payments','₹','green')}${displayCard('Outstanding',money(financeInvoices.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0)),'Open invoice balances','◷','orange')}${displayCard('Overdue',money(financeOverdue.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0)),'Past-due invoices','!','violet')}</div>`:'';
 const operationAlerts=`${planHasFeature('payments')?`<button class="text-link" data-page-go="invoices">${financeOverdue.length} overdue invoices · ${money(financeOverdue.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0))} outstanding →</button><button class="text-link" data-page-go="invoices">${remindersDue.length} payment reminders due →</button>`:''}${planHasFeature('subsidies')?`<button class="text-link" data-page-go="subsidies">${stuckSubsidies.length} subsidy applications older than 45 days →</button>`:''}${planHasFeature('afterSales')?`<button class="text-link" data-page-go="afterSales">${renewalAlerts.length} AMC renewals due within 30 days →</button><button class="text-link" data-page-go="afterSales">${openTickets.length} open service tickets →</button>`:''}<button class="text-link" data-page-go="surveys">${visible(db.surveys).filter(x=>x.status!=='Completed').length} surveys not completed →</button>`;
 const operationsPanel=`<div class="panel pad"><div class="panel-head"><div><div class="panel-title">Operations & service alerts</div><div class="panel-subtitle">Workspace work requiring attention</div></div></div><div class="stage-list">${operationAlerts}</div><p class="privacy">In-app reminder indicators only; external email delivery is not configured.</p></div>`;
 const documentationCards=documentationEnabled()?`<div class="stat-grid documentation-dashboard-cards"><button class="stat-card" type="button" data-page-go="documentationTasks"><span class="stat-label">Active documented projects</span><strong>${documentationMetrics.activeDocumentedProjects}</strong><small>Open project checklists</small></button><button class="stat-card" type="button" data-page-go="documentationTasks"><span class="stat-label">Pending required documents</span><strong>${documentationMetrics.projectsWithPendingRequired}</strong><small>Distinct projects · required only</small></button><button class="stat-card" type="button" data-page-go="documentationTasks"><span class="stat-label">Awaiting authority action</span><strong>${documentationMetrics.projectsAwaitingAuthority}</strong><small>Applicable active applications</small></button><button class="stat-card" type="button" data-page-go="documentationTasks"><span class="stat-label">Closed documentation</span><strong>${documentationMetrics.closedDocumentationProjects}</strong><small>Closed checklists only</small></button><button class="stat-card" type="button" data-page-go="subsidies"><span class="stat-label">Pending subsidy claims</span><strong>${documentationMetrics.pendingSubsidyClaims}</strong><small>Claims, not project count or invoice credit</small></button></div>`:'';
 return `<div class="stat-grid">${displayCard('Total enquiries',String(leads.length),'All leads in your workspace','♙','blue')}${displayCard('Open pipeline',money(pipelineValue),'Quoted value of open opportunities','₹','green')}${displayCard('Follow-ups due',String(due.length),'Pending today or overdue','◷','orange')}${displayCard('Deals won',String(won.length),`${wonMonth.length} marked won this month`,'✓','violet')}</div>${financeSummary}${documentationCards}
 <div class="dash-grid dashboard-overview-grid"><div class="dashboard-pipeline-stack"><div class="panel pad"><div class="panel-title">Sales pipeline</div><div class="panel-subtitle">Current opportunities by sales stage</div><div class="funnel">${phase.filter(stage=>stage.count>0).map(stage=>`<span style="flex:${stage.count};background:${stage.color}" title="${esc(stage.name)}: ${stage.count}"></span>`).join('')}</div><div class="stage-list">${phase.map(stage=>`<div class="stage-row"><span class="stage-name">${esc(stage.name)}</span><span class="track"><span class="fill" style="width:${stage.count/max*100}%;display:block;background:${stage.color}"></span></span><span class="stage-count">${stage.count}</span></div>`).join('')}</div></div>
 <div class="panel dashboard-upcoming"><div class="panel-head"><div><div class="panel-title">Upcoming actions</div><div class="panel-subtitle">Follow-ups requiring attention</div></div><button class="text-link" data-page-go="followups">View all →</button></div><div class="activity-list">${due.length?due.sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,6).map(followup=>`<div class="activity"><div class="activity-icon">◷</div><div class="activity-copy"><strong>${esc(leadOf(followup.leadId)?.customerName||'Customer')} — ${esc(followup.type)}</strong><span>${esc(followup.notes||'Follow up with customer')}</span></div><time>${dateLabel(followup.dueDate)}</time></div>`).join(''):empty('You are caught up on follow-ups.')}</div></div></div><div class="dashboard-right-stack">${statusPanel}${teamPanel}${operationsPanel}</div></div>
 <div class="dash-grid dashboard-secondary-grid"><div class="panel"><div class="panel-head"><div><div class="panel-title">Recent leads</div><div class="panel-subtitle">Your newest solar opportunities</div></div><button class="text-link" data-page-go="leads">All leads →</button></div>${table(['Customer','Capacity','Status','Owner','Action'],latest.map(lead=>`<tr><td><strong>${esc(lead.customerName)}</strong><small>${esc(lead.city||'—')} · ${esc(lead.category)}</small></td><td>${fmtKw(lead.capacityKw)}</td><td>${tag(lead.stage)}</td><td>${userChip(lead.assignedTo)}</td><td><button class="cell-action" data-act="edit-lead" data-id="${esc(lead.id)}">View →</button></td></tr>`).join(''))}</div></div>`
}
function filterBar(placeholder,options,filterLabel='All statuses'){return `<div class="filters"><label class="searchbox"><input id="filter-search" placeholder="${placeholder}" value="${esc(searchText)}"></label><select id="filter-status" class="select"><option value="">${filterLabel}</option>${options.map(x=>`<option value="${esc(x)}" ${selectedFilter===x?'selected':''}>${esc(x)}</option>`).join('')}</select></div>`}
function matching(rows,selector){let text=searchText.toLowerCase();return rows.filter(r=>!selectedFilter||(currentPage==='quotations'?normalizeQuotationStatus(r.status):r.status)===selectedFilter||r.displayStatus===selectedFilter||r.stage===selectedFilter).filter(r=>!text||selector(r).toLowerCase().includes(text))}
function renderLeads(){let rows=matching(visible(db.leads),l=>[l.customerName,l.phone,l.city,l.category,personOf(l.assignedTo)].join(' ')).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));return `<div class="panel"><div class="table-top"><div><div class="panel-title">Customer enquiries <span class="muted-small">(${rows.length})</span></div><div class="panel-subtitle">All residential, commercial and industrial opportunities</div></div>${filterBar('Search customer, phone, city...',STAGES)}</div>${table(['Customer','Solar need','Salesperson','Lead source','Next follow-up','Status','Action'],rows.map(l=>`<tr><td><strong>${esc(l.customerName)}</strong><small>${phoneLink(l.phone)}</small><small>${esc(l.city||'—')}</small></td><td><strong>${fmtKw(l.capacityKw)}</strong><small>${esc(l.category)}</small></td><td>${userChip(l.assignedTo)}</td><td>${esc(l.source||'—')}</td><td>${dateLabel(l.nextFollowUp)}</td><td>${tag(l.stage)}</td><td><button class="cell-action" data-act="edit-lead" data-id="${esc(l.id)}">Edit →</button></td></tr>`).join(''))}</div>`}
const leadTemplateHeaders=['Customer / company name','Mobile number','City / district','Project category','Expected solar capacity (kWp)','Monthly EB bill (₹)','Lead source','Sales stage','Next follow-up (YYYY-MM-DD)','Customer requirement / remarks'];
const importHeaderFields={'customer company name':'customerName','customer name':'customerName','customername':'customerName','mobile number':'phone','mobile':'phone','phone':'phone','city district':'city','city':'city','project category':'category','category':'category','expected solar capacity kwp':'capacityKw','capacity kwp':'capacityKw','capacitykw':'capacityKw','monthly eb bill':'monthlyBill','monthly bill':'monthlyBill','monthlybill':'monthlyBill','lead source':'source','source':'source','sales stage':'stage','stage':'stage','next follow up yyyy mm dd':'nextFollowUp','next follow up':'nextFollowUp','nextfollowup':'nextFollowUp','customer requirement remarks':'notes','remarks':'notes','notes':'notes'};
function downloadLeadTemplate(){const csv=leadTemplateHeaders.map(value=>'"'+value.replace(/"/g,'""')+'"').join(',');const blob=new Blob(['\uFEFF'+csv+'\r\n'],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='MySolarDesk_Lead_Import_Template.csv';document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),500)}
function parseLeadCsv(text){
 const rows=[];let row=[],field='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){field+='"';i++}else if(ch==='"')quoted=false;else field+=ch}else if(ch==='"'&&field==='')quoted=true;else if(ch===','){row.push(field);field=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);if(row.some(value=>value.trim()!==''))rows.push(row);row=[];field=''}else field+=ch}
 if(quoted)throw Error('The CSV has an unfinished quoted field. Check the file and try again.');
 row.push(field);if(row.some(value=>value.trim()!==''))rows.push(row);
 if(rows.length<2)throw Error('The CSV needs a header row and at least one lead.');
 const normalize=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),headers=rows[0].map(value=>importHeaderFields[normalize(value)]||importHeaderFields[normalize(value).replace(/ /g,'')]);
 for(const fieldName of ['customerName','phone','capacityKw'])if(!headers.includes(fieldName))throw Error(`Missing required column: ${leadTemplateHeaders[['customerName','phone','capacityKw'].indexOf(fieldName)]}. Download a fresh template and keep its column headers.`);
 return rows.slice(1).map(values=>{const data={customerName:'',phone:'',city:'',category:'Residential',capacityKw:'',monthlyBill:'',source:'Referral',stage:'New',nextFollowUp:'',notes:''};headers.forEach((name,index)=>{if(name)data[name]=(values[index]||'').trim()});return validateLeadImportRow(data)})
}
function importDate(value){
 const raw=String(value||'').trim();if(!raw)return '';
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){const date=new Date(`${raw}T00:00:00Z`);return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===raw?raw:null}
 if(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(raw)){const [day,month,year]=raw.split('/').map(Number),date=new Date(Date.UTC(year,month-1,day));return date.getUTCFullYear()===year&&date.getUTCMonth()===month-1&&date.getUTCDate()===day?date.toISOString().slice(0,10):null}
 if(/^\d{1,5}(\.\d+)?$/.test(raw)){const date=new Date(Date.UTC(1899,11,30)+Math.floor(Number(raw))*86400000);return date.toISOString().slice(0,10)}
 const parsed=new Date(raw);return Number.isNaN(parsed.valueOf())?null:parsed.toISOString().slice(0,10)
}
function validateLeadImportRow(data){
 const row={...data,customerName:String(data.customerName||'').trim(),phone:String(data.phone||'').trim(),city:String(data.city||'').trim(),notes:String(data.notes||'').trim()};
 const errors=[];
 if(!row.customerName)errors.push('Customer name is required');
 if(!row.phone)errors.push('Mobile number is required');
 const capacity=String(row.capacityKw??'').replace(/,/g,'').trim(),capacityNumber=Number(capacity);if(!capacity||!Number.isFinite(capacityNumber)||capacityNumber<=0)errors.push('Capacity must be greater than 0');else row.capacityKw=capacityNumber;
 const bill=String(row.monthlyBill??'').replace(/,/g,'').trim();if(bill&&(!Number.isFinite(Number(bill))||Number(bill)<0))errors.push('Monthly EB bill must be 0 or greater');else if(bill)row.monthlyBill=Number(bill);else row.monthlyBill='';
 const option=(value,choices,fallback,label)=>{const match=choices.find(choice=>choice.toLowerCase()===String(value||'').trim().toLowerCase());if(match)return match;errors.push(`Choose a valid ${label}`);return fallback};
 row.category=option(row.category,types,'Residential','project category');row.source=option(row.source,SOURCES,'Referral','lead source');row.stage=option(normalizeLeadStage(row.stage),STAGES,'New','sales stage');
 const date=importDate(row.nextFollowUp);if(date===null)errors.push('Next follow-up must be a valid date');else row.nextFollowUp=date;
 return {data:row,errors}
}
function renderLeadImportPreview(){
 const rows=leadImportRows,valid=rows.filter(row=>!row.errors.length).length,canImport=leadImportReady&&valid===rows.length;
 const input=(index,name,value,type='text',extra='')=>`<input class="import-cell" data-import-row="${index}" data-import-field="${name}" aria-label="Row ${index+1} ${name}" type="${type}" value="${esc(value)}" ${extra}>`;
 const selectInput=(index,name,value,options,disabled='')=>`<select class="import-cell" data-import-row="${index}" data-import-field="${name}" aria-label="Row ${index+1} ${name}" ${disabled}>${options.map(option=>`<option value="${esc(option)}" ${option===value?'selected':''}>${esc(option)}</option>`).join('')}</select>`;
 const pageCount=Math.ceil(rows.length/IMPORT_PAGE_SIZE);leadImportPage=Math.min(leadImportPage,Math.max(0,pageCount-1));const start=leadImportPage*IMPORT_PAGE_SIZE,visibleRows=rows.slice(start,start+IMPORT_PAGE_SIZE);
 const disabled=busy||Boolean(leadImportProgress?.leadSaved||leadImportProgress?.historySaved);
 const body=visibleRows.map((entry,offset)=>{const index=start+offset,row=entry.data,lock=disabled?'disabled':'';return `<tr><td>${index+1}</td><td>${input(index,'customerName',row.customerName,'text',lock)}</td><td>${input(index,'phone',row.phone,'tel',lock)}</td><td>${input(index,'city',row.city,'text',lock)}</td><td>${selectInput(index,'category',row.category,types,lock)}</td><td>${input(index,'capacityKw',row.capacityKw,'number',`min="0.1" step="0.1" ${lock}`)}</td><td>${input(index,'monthlyBill',row.monthlyBill,'number',`min="0" step="any" ${lock}`)}</td><td>${selectInput(index,'source',row.source,SOURCES,lock)}</td><td>${selectInput(index,'stage',row.stage,STAGES,lock)}</td><td>${input(index,'nextFollowUp',row.nextFollowUp,'date',lock)}</td><td>${input(index,'notes',row.notes,'text',lock)}</td><td>${entry.errors.length?`<span class="import-row-error">${esc(entry.errors.join('; '))}</span>`:'<span class="import-row-valid">Ready</span>'}</td></tr>`}).join('');
 const previewPages=pageCount>1?`<div class="pagination"><span>Preview rows ${start+1}–${Math.min(start+IMPORT_PAGE_SIZE,rows.length)} of ${rows.length}</span><div><button class="btn subtle" type="button" data-import-page="${leadImportPage-1}" ${leadImportPage===0?'disabled':''}>Previous</button><span>Page ${leadImportPage+1} of ${pageCount}</span><button class="btn subtle" type="button" data-import-page="${leadImportPage+1}" ${leadImportPage>=pageCount-1?'disabled':''}>Next</button></div></div>`:'';
 const progress=leadImportProgress?`<div class="import-progress"><progress max="${rows.length*2}" value="${leadImportProgress.leadSaved+leadImportProgress.historySaved}"></progress><span>${leadImportProgress.leadSaved} / ${rows.length} leads saved · ${leadImportProgress.historySaved} / ${rows.length} audit entries saved</span></div>`:'';
 const status=leadImportProgress?`${leadImportProgress.leadSaved===rows.length&&leadImportProgress.historySaved===rows.length?'Import complete.':`${leadImportProgress.leadSaved} leads and ${leadImportProgress.historySaved} audit entries saved. Retry to resume after the failed batch.`}`:leadImportReady?(canImport?'All rows are updated and ready to import.':'Update the rows with errors before importing.'):'Edit any fields, then update the preview before importing.';
 const confirmLabel=leadImportProgress?'Resume import remaining':`Confirm and import ${rows.length} leads`;
 return `<div class="panel lead-import-preview"><div class="table-top"><div><div class="panel-title">Review imported leads <span class="muted-small">(${rows.length})</span></div><div class="panel-subtitle">${valid} ready · ${rows.length-valid} need attention</div></div><div class="import-actions"><button class="btn subtle" type="button" data-import-cancel ${disabled?'disabled':''}>Cancel</button><button class="btn subtle" type="button" data-import-update ${disabled?'disabled':''}>Update preview</button><button class="btn primary" type="button" data-import-confirm ${canImport&&!busy?'':'disabled'}>${confirmLabel}</button></div></div><div class="info-note import-guidance">Review and edit each row below. Click <strong>Update preview</strong> to validate your edits; all rows must be valid before importing. Leads will be assigned to your account. Imports are saved in chunks, with one audit entry per imported lead.</div>${previewPages}<div class="table-scroll"><table class="table import-table"><thead><tr>${['#','Customer / company','Mobile','City','Category','Capacity (kWp)','Monthly bill (₹)','Source','Stage','Next follow-up','Remarks','Validation'].map(header=>`<th>${header}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>${previewPages}${progress}<div class="import-status">${status}</div></div>`
}
function saveVisibleLeadImportEdits(){
 const controls=document.querySelectorAll('#page-content [data-import-field]');
 controls.forEach(control=>{const index=Number(control.dataset.importRow),field=control.dataset.importField;if(leadImportRows[index])leadImportRows[index].data[field]=control.value});
}
function updateLeadImportPreview(){
 saveVisibleLeadImportEdits();
 leadImportRows=leadImportRows.map(entry=>validateLeadImportRow(entry.data));leadImportReady=true;render()
}
function readLeadImportFile(file){
 if(file.size>5*1024*1024){toast('CSV files must be 5 MB or smaller.',true);return}
 file.text().then(text=>{const rows=parseLeadCsv(text);if(rows.length>MAX_IMPORT_ROWS)throw Error(`Import up to ${MAX_IMPORT_ROWS.toLocaleString()} leads at a time. Split this file into smaller CSV files.`);leadImportRows=rows;leadImportReady=false;leadImportPage=0;leadImportProgress=null;searchText='';selectedFilter='';render();toast(`${rows.length} leads loaded for review`)}).catch(error=>toast(`Could not read the import file: ${error.message||error}`,true))
}
async function importReviewedLeads(){
 if(busy||!leadImportRows||!leadImportReady)return;
 if(leadImportRows.some(row=>row.errors.length)){toast('Fix all row errors and update the preview before importing.',true);return}
 const count=leadImportRows.length;
 if(isDemo&&count>500){toast('Imports over 500 leads require a connected Firebase workspace; demo data is stored in this browser.',true);return}
 if(!leadImportProgress&&!confirm(`Import ${count} leads into your lead list now?`))return;
 busy=true;leadImportProgress=leadImportProgress||{leadSaved:0,historySaved:0};const entries=leadImportRows;document.querySelectorAll('#page-content [data-import-field]').forEach(control=>control.disabled=true);
 const confirmButton=$('#page-content [data-import-confirm]');if(confirmButton)confirmButton.disabled=true;
 try{
  if(isDemo){
   for(const entry of entries){const now=stamp(),id=entry.id||`L-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`,assignedTo=defaultRecordAssignee();entry.id=id;entry.createdAt=entry.createdAt||now;entry.leadSaved=true;db.leads.unshift({...entry.data,id,tenantId:tenantId(),assignedTo,createdAt:entry.createdAt,createdBy:uid(),updatedAt:entry.createdAt});db.history.unshift({id:`H-${id}`,recordType:'sales',recordId:id,leadId:id,tenantId:tenantId(),feature:'leads',assignedTo,actorId:uid(),actorName:currentUser.name||'Team member',event:'Record imported',comment:'Imported from CSV',createdAt:entry.createdAt});entry.historySaved=true}
   saveDemo();leadImportProgress.leadSaved=count;leadImportProgress.historySaved=count
  }else{
   const {collection,doc,writeBatch}=fb.api;
   for(const entry of entries)if(!entry.id){entry.id=doc(collection(fb.store,'leads')).id;entry.createdAt=stamp();entry.historyId=doc(collection(fb.store,'history')).id}
   for(let index=0;index<entries.length;index+=IMPORT_BATCH_SIZE){
    const chunk=entries.slice(index,index+IMPORT_BATCH_SIZE).filter(entry=>!entry.leadSaved);if(!chunk.length)continue;
    const batch=writeBatch(fb.store);
    for(const entry of chunk)batch.set(doc(fb.store,'leads',entry.id),{...entry.data,capacityKw:num(entry.data.capacityKw),monthlyBill:num(entry.data.monthlyBill),tenantId:tenantId(),assignedTo:defaultRecordAssignee(),createdAt:entry.createdAt,createdBy:uid(),updatedAt:entry.createdAt});
    await batch.commit();chunk.forEach(entry=>{entry.leadSaved=true});leadImportProgress.leadSaved=entries.filter(entry=>entry.leadSaved).length;updateImportProgress()
   }
   const pendingHistory=entries.filter(entry=>!entry.historySaved);
   for(let index=0;index<pendingHistory.length;index+=IMPORT_HISTORY_BATCH_SIZE*10){
    const windowRows=pendingHistory.slice(index,index+IMPORT_HISTORY_BATCH_SIZE*10),chunks=[];
    for(let offset=0;offset<windowRows.length;offset+=IMPORT_HISTORY_BATCH_SIZE)chunks.push(windowRows.slice(offset,offset+IMPORT_HISTORY_BATCH_SIZE));
    const results=await Promise.allSettled(chunks.map(async chunk=>{
     const batch=writeBatch(fb.store);
     for(const entry of chunk)batch.set(doc(fb.store,'history',entry.historyId),{recordType:'sales',recordId:entry.id,leadId:entry.id,tenantId:tenantId(),feature:'leads',assignedTo:defaultRecordAssignee(),actorId:uid(),actorName:currentUser.name||'Team member',event:'Record imported',comment:'Imported from CSV',createdAt:entry.createdAt});
     await batch.commit();chunk.forEach(entry=>{entry.historySaved=true})
    }));
    leadImportProgress.historySaved=entries.filter(entry=>entry.historySaved).length;updateImportProgress();
    const failed=results.find(result=>result.status==='rejected');if(failed)throw failed.reason
   }
   const importedLeads=entries.map(entry=>({id:entry.id,...entry.data,capacityKw:num(entry.data.capacityKw),monthlyBill:num(entry.data.monthlyBill),tenantId:tenantId(),assignedTo:defaultRecordAssignee(),createdAt:entry.createdAt,createdBy:uid(),updatedAt:entry.createdAt}));
   const importedHistory=entries.map(entry=>({id:entry.historyId,recordType:'sales',recordId:entry.id,leadId:entry.id,tenantId:tenantId(),feature:'leads',assignedTo:defaultRecordAssignee(),actorId:uid(),actorName:currentUser.name||'Team member',event:'Record imported',comment:'Imported from CSV',createdAt:entry.createdAt}));
   db.leads=importedLeads.concat(db.leads);db.history=importedHistory.concat(db.history)
  }
 }catch(error){busy=false;render();toast(`Import paused after ${leadImportProgress.leadSaved} leads and ${leadImportProgress.historySaved} audit entries. Retry to resume. ${error.message||error}`,true);return}
 leadImportRows=null;leadImportReady=false;leadImportProgress=null;busy=false;render();toast(`${count} leads imported successfully`)
}
function updateImportProgress(){const progress=$('#page-content .import-progress progress'),label=$('#page-content .import-progress span'),status=$('#page-content .import-status');if(progress)progress.value=leadImportProgress.leadSaved+leadImportProgress.historySaved;if(label)label.textContent=`${leadImportProgress.leadSaved} / ${leadImportRows.length} leads saved · ${leadImportProgress.historySaved} / ${leadImportRows.length} audit entries saved`;if(status)status.textContent=`Saving in chunks: ${leadImportProgress.leadSaved} leads and ${leadImportProgress.historySaved} audit entries saved.`}
function renderFollowups(){let rows=matching(visible(db.followups).map(f=>({...f,status:normalizeFollowupStatus(f.status)})),f=>[leadOf(f.leadId)?.customerName||'',f.type,f.notes,personOf(f.assignedTo)].join(' ')).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));let overdue=rows.filter(f=>f.status==='Scheduled'&&f.dueDate<today()).length;return `<div class="stat-grid">${displayCard('Scheduled',String(visible(db.followups).filter(f=>normalizeFollowupStatus(f.status)==='Scheduled').length),'Scheduled activities','◷','blue')}${displayCard('Overdue',String(overdue),'Needs immediate action','!','orange')}${displayCard('Completed',String(visible(db.followups).filter(f=>normalizeFollowupStatus(f.status)==='Completed').length),'Finished tasks','✓','green')}${displayCard('Due today',String(visible(db.followups).filter(f=>normalizeFollowupStatus(f.status)==='Scheduled'&&f.dueDate===today()).length),'Today\'s follow-ups','▣','violet')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Follow-up schedule</div><div class="panel-subtitle">Contact history and upcoming tasks</div></div>${filterBar('Search customer, action...',FOLLOWUP_STAGES)}</div>${table(['Customer','Activity','Due date','Assigned to','Status','Action'],rows.map(f=>`<tr><td><strong>${esc(leadOf(f.leadId)?.customerName||'Unknown lead')}</strong><small>${esc(f.notes||'—').slice(0,62)}</small></td><td>${esc(f.type)}</td><td><span style="color:${f.status==='Scheduled'&&f.dueDate<today()?'#d26b55':'inherit'}">${dateLabel(f.dueDate)}</span></td><td>${userChip(f.assignedTo)}</td><td>${tag(f.status)}</td><td><button class="cell-action" data-act="edit-followup" data-id="${esc(f.id)}">Update →</button></td></tr>`).join(''))}</div>`}
function renderQuotes(){let rows=matching(visible(db.quotations),q=>[leadOf(q.leadId)?.customerName,q.systemType,q.status==='Accepted'?'Confirmed':q.status,q.productName,personOf(q.assignedTo)].join(' '));const total=rows.reduce((s,q)=>s+num(q.price),0);return `<div class="stat-grid">${displayCard('Quotes created',String(rows.length),'All proposals','▤','blue')}${displayCard('Total quoted',money(total),'GST included where configured','₹','green')}${displayCard('Confirmed',String(rows.filter(q=>q.status==='Accepted').length),'Customer-approved proposals','✓','violet')}${displayCard('Awaiting reply',String(rows.filter(q=>['Sent','Revised'].includes(q.status)).length),'Sent or revised proposals','◷','orange')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Quotations</div><div class="panel-subtitle">Catalog pricing, GST, subsidy estimates and customer confirmation</div></div>${filterBar('Search customer or system...',QUOTESTATUS.map(status=>status==='Accepted'?'Confirmed':status))}</div>${table(['Quotation','Customer','System','Capacity','Gross incl. GST','Customer after subsidy','Status','Action'],rows.map(q=>`<tr><td><strong>${esc(q.id.slice(0,12))}</strong><small>Valid until ${dateLabel(q.validUntil)}</small></td><td><strong>${esc(leadOf(q.leadId)?.customerName||'—')}</strong></td><td>${esc(q.systemType)}<small>${esc(q.productName||'Manual pricing')}</small></td><td>${fmtKw(q.capacityKw)}</td><td><strong>${money(q.price)}</strong><small>GST ${num(q.gstRate)}% · ${money(q.gstAmount)}</small></td><td><strong>${money(q.customerPayable??q.price)}</strong><small>Subsidy estimate ${money(num(q.centralSubsidy)+num(q.stateSubsidy))}</small></td><td>${tag(q.status==='Accepted'?'Confirmed':q.status)}</td><td><button class="cell-action" data-print-quote="${esc(q.id)}">Print →</button><button class="cell-action" data-act="edit-quotation" data-id="${esc(q.id)}">Update</button></td></tr>`).join(''))}<p class="privacy">Subsidy is an estimate only. Confirm current central/state eligibility and tax treatment before issuing a customer offer.</p></div>`}
function quotationLogoDataUrl(logo){return typeof logo==='string'&&logo.length<=250000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)}
function quotationLogoData(){const logo=db.workspace?.quotationLogo;return quotationLogoDataUrl(logo)?logo:''}
function canUploadQuotationLogo(){return businessManager()&&!superAdmin()}
async function saveQuotationLogo(logo){if(!canUploadQuotationLogo())throw Error('Only the Business Owner can manage quotation branding.');if(logo&&!quotationLogoDataUrl(logo))throw Error('Choose a valid PNG, JPEG or WebP logo.');const updatedAt=stamp();if(isDemo){const previous=db.workspace;db.workspace={...db.workspace,quotationLogo:logo,updatedAt};try{localStorage.setItem(demoStorageKey,JSON.stringify(db))}catch(error){db.workspace=previous;console.warn('Demo browser storage unavailable',error);throw Error('The quotation logo could not be saved in this browser. Check storage availability and try again.')}}else{if(!tenantId())throw Error('Select a company workspace before changing its logo.');await fb.api.updateDoc(fb.api.doc(fb.store,'workspaces',tenantId()),{quotationLogo:logo,updatedAt});db.workspace={...db.workspace,quotationLogo:logo,updatedAt}}render();toast(logo?'Quotation logo saved.':'Quotation logo removed.')}
function canManageCompanyProfile(){return businessManager()&&!superAdmin()}
async function saveCompanyProfile(){
 if(!canManageCompanyProfile())throw Error('Only the Business Owner can manage the company profile.');
 const value=name=>String($('#page-content [name="'+name+'"]')?.value||'').trim();
 const name=value('companyName'),companyProfile={address:value('companyAddress'),phone:value('companyPhone'),email:value('companyEmail'),gstin:value('companyGstin'),authorizedSignatory:value('companySignatory')},quotationDefaults={scopeInclusions:value('scopeInclusions'),termsAndConditions:value('companyTerms')};
 if(!name)throw Error('Enter the company name.');
 if(name.length>120||companyProfile.address.length>500||companyProfile.phone.length>40||companyProfile.email.length>160||companyProfile.gstin.length>30||companyProfile.authorizedSignatory.length>120)throw Error('One or more company profile fields exceed their maximum length.');
 if(quotationDefaults.scopeInclusions.length>10000||quotationDefaults.termsAndConditions.length>10000)throw Error('Scope and terms must each be 10,000 characters or fewer.');
 if(companyProfile.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyProfile.email))throw Error('Enter a valid company email address.');
 const updatedAt=stamp(),changes={name,companyProfile,quotationDefaults,updatedAt},previous=db.workspace;
 if(isDemo){
  db.workspace={...db.workspace,...changes};
  try{localStorage.setItem(demoStorageKey,JSON.stringify(db))}
  catch(error){db.workspace=previous;console.warn('Demo browser storage unavailable',error);throw Error('The company profile could not be saved in this browser. Check storage availability and try again.')}
 }else{
  if(!tenantId())throw Error('Select a company workspace before changing its profile.');
  const batch=fb.api.writeBatch(fb.store);
  batch.update(fb.api.doc(fb.store,'workspaces',tenantId()),changes);
  batch.update(fb.api.doc(fb.store,'tenantDirectory',tenantId()),{name,updatedAt});
  await batch.commit();
  db.workspace={...db.workspace,...changes};
  db.workspaces=db.workspaces.map(workspace=>workspace.id===tenantId()?{...workspace,...changes}:workspace);
 }
 $('#company-name').textContent=companyName();render();toast('Company profile and quotation defaults saved.')
}
async function uploadQuotationLogo(file){if(!canUploadQuotationLogo())throw Error('Only the Business Owner can manage quotation branding.');if(!file)return;if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPEG or WebP image.');if(file.size>180*1024)throw Error('The logo must be 180 KB or smaller.');const image=await createImageBitmap(file);const validDimensions=image.width<=4096&&image.height<=4096&&image.width*image.height<=16000000;image.close();if(!validDimensions)throw Error('The logo image must be no larger than 4096 × 4096 pixels.');const logo=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.addEventListener('load',()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('Could not read the logo file.')));reader.addEventListener('error',()=>reject(reader.error||Error('Could not read the logo file.')));reader.readAsDataURL(file)});if(!quotationLogoDataUrl(logo))throw Error('The selected file is not a supported image.');await saveQuotationLogo(logo)}
function renderQuotationBranding(){const logo=quotationLogoData(),canUpload=canUploadQuotationLogo();if(!logo&&!canUpload)return '';return `<div class="panel quote-branding-panel"><div class="quote-branding-preview">${logo?`<img src="${logo}" alt="${esc(companyName())} logo">`:'<span>No logo uploaded</span>'}</div><div class="quote-branding-copy"><h2>Quotation branding</h2><p>Upload your company logo to display it on every printed quotation.</p>${canUpload?`<label class="btn subtle quote-logo-upload">Upload logo<input type="file" data-quotation-logo-file accept="image/png,image/jpeg,image/webp"></label><small>PNG, JPEG or WebP · up to 180 KB</small>${logo?'<button class="cell-action" type="button" data-remove-quotation-logo>Remove logo</button>':''}`:'<small>Only the Business Owner can change this logo.</small>'}</div></div>`}
function renderSolarKitsPanel(){
 const kits=visible(db.solarKits||[]);
 return `<div class="panel"><div class="table-top"><div><div class="panel-title">Legacy solar-kit materials <span class="muted-small">(${kits.length})</span></div><div class="panel-subtitle">These records are materials-only. Configure capacity and the one customer selling price in Solar Packages & Pricing.</div></div>${canManageSolarKits()?'<button class="btn subtle" type="button" data-new-solar-kit>+ Create materials list</button>':''}</div>${kits.length?table(['Materials list','System type','Materials','Action'],kits.map(kit=>`<tr><td><strong>${esc(kit.name)}</strong></td><td>${esc(kit.systemType)}</td><td>${(kit.items||[]).length} components</td><td>${canManageSolarKits()?`<button class="cell-action" data-edit-solar-kit="${esc(kit.id)}">Update materials</button>`:'Read only'}</td></tr>`).join('')):empty('No legacy solar-kit material lists are configured.')}</div>`
}
function configFieldOptions(type){
 const options={
  status:['Draft','Active','Inactive'],
  systemType:['On-grid','Hybrid','Off-grid'],
  panelClassification:['','DCR','NDCR'],
  systemCompatibility:['','On-grid','Hybrid','Both'],
  phase:['','Single Phase','Three Phase'],
  supplyScope:['Solar Kit Only','Solar Kit + BOS'],
  pricingMethod:['Fixed Package Pricing','Per kWp Pricing','Capacity Slab Pricing'],
  packagePricingMethod:SOLAR_PACKAGE_PRICING_METHODS,
  capacityBasis:[{id:'nominal-ac',name:'Nominal inverter capacity (kW)'},{id:'installed-dc',name:'Installed DC capacity (kWp)'}],
  gstInclusion:['Exclusive','Inclusive'],
  customerCategory:['','Residential','Commercial','Industrial','Agricultural'],
  materialCategory:(db.materialCategories||[]).map(item=>({id:item.name,name:item.name})),
  productCategory:['Budget','Standard','Premium'],
  kitCategoryId:(db.kitCategories||[]).map(item=>({id:item.id,name:item.name})),
  systemConfigurationId:(db.systemConfigurations||[]).map(item=>({id:item.id,name:item.name})),
  structureConfigurationId:(db.structureConfigurations||[]).map(item=>({id:item.id,name:item.name})),
  bomTemplateId:(db.bomTemplates||[]).map(item=>({id:item.id,name:item.name})),
  customerPriceBookId:(db.customerPriceBooks||[]).map(item=>({id:item.id,name:item.name})),
  paymentTemplateId:(db.paymentTemplates||[]).map(item=>({id:item.id,name:item.name})),
  gstProfileId:(db.gstProfiles||[]).map(item=>({id:item.id,name:item.name}))
 };
 return options[type]||[];
}
function quotationConfigInput(record,field){
 const [name,label,type,required]=field,value=record[name];
 if(type==='json')return textarea(name,label,value===undefined?'[]':JSON.stringify(value,null,2));
 if(type==='priceSlabs')return '';
 if(type==='materialPricingBasis'){
  const options=materialPricingBasisOptions(record.materialCategory);
  const current=value??(record.materialCode?'unit':defaultMaterialPricingBasis(record.materialCategory));
  return select(name,label,options,current,Boolean(required));
 }
 if(type==='textarea')return textarea(name,label,value||'');
 if(type==='status'||type==='systemType'||type==='panelClassification'||type==='systemCompatibility'||type==='phase'||type==='supplyScope'||type==='pricingMethod'||type==='packagePricingMethod'||type==='capacityBasis'||type==='gstInclusion'||type==='customerCategory'||type==='materialCategory'||type==='productCategory'||type==='kitCategoryId'||type==='systemConfigurationId'||type==='structureConfigurationId'||type==='bomTemplateId'||type==='customerPriceBookId'||type==='paymentTemplateId'||type==='gstProfileId'){
  const options=configFieldOptions(type);
  const defaultValue=type==='status'?'Draft':type==='packagePricingMethod'?'Manual — fixed selling price':'';
  return select(name,label,options.length?options:[''],value??defaultValue,Boolean(required));
 }
 if(type==='boolean')return select(name,label,[{id:'false',name:'No'},{id:'true',name:'Yes'}],value===true?'true':'false');
 const inputType=type==='number'||type==='computed'?'number':type==='date'?'date':'text';
 const extra=type==='number'||type==='computed'?`min="0" step="0.01" ${type==='computed'?'readonly':''}`:'';
 return input(name,label,value??'',inputType,Boolean(required),extra);
}
function materialPricingBasisOptions(category){
 const basis=defaultMaterialPricingBasis(category);
 const labels={
  'solar-capacity-kwp':'Per kWp',
  'inverter-capacity-kwh':'Per kWh',
  'mounting-height-pair':'Per mounting structure at this height pair',
  'cable-length-m':'Per metre',
  'earthing-node':'Per earthing node',
  unit:'Per material item'
 };
 return [...new Set([basis,'unit'])].map(id=>({id,name:labels[id]}));
}
function materialPricingUnit(basis){
 return ({
  'solar-capacity-kwp':'kWp',
  'inverter-capacity-kwh':'kWh',
  'mounting-height-pair':'structure at the selected height pair',
  'cable-length-m':'metre',
  'earthing-node':'earthing node',
  unit:'item'
 })[basis]||'item';
}
function quotationMaterialUnit(material){
 return material.materialCategory==='Solar PV Module'?'panel':material.uom||'unit'
}
function bindMaterialPricingFields(root){
 const category=root.querySelector('[name="materialCategory"]'),basis=root.querySelector('[name="pricingBasis"]');
 const quotationPrice=root.querySelector('[name="quotationUnitPrice"]'),unitControl=root.querySelector('[name="uom"]');
 if(!category||!basis)return;
 if(!root.querySelector('[name="materialCode"]')?.value&&category.value){
  const options=materialPricingBasisOptions(category.value);
  basis.innerHTML=options.map(option=>`<option value="${esc(option.id)}">${esc(option.name)}</option>`).join('');
  basis.value=defaultMaterialPricingBasis(category.value)
 }
 const update=()=>{
  if(quotationPrice)quotationPrice.closest('label').firstChild.textContent=`New generator price per ${category.value==='Solar PV Module'?'panel':unitControl?.value||'unit'} (₹)`;
  const selectedBasis=basis.value||'unit';
  const dimensions={
   capacityKwp:selectedBasis==='solar-capacity-kwp',
   capacityKwh:selectedBasis==='inverter-capacity-kwh',
   northHeight:selectedBasis==='mounting-height-pair',
   southHeight:selectedBasis==='mounting-height-pair',
   heightUnit:selectedBasis==='mounting-height-pair'
  };
  for(const [name,visible] of Object.entries(dimensions)){
   const control=root.querySelector(`[name="${name}"]`);
   if(control)control.closest('label').classList.toggle('hidden',!visible);
  }
  const price=root.querySelector('[name="customerUnitPrice"]');
  if(price)price.closest('label').firstChild.textContent=selectedBasis==='inverter-capacity-kwh'
   ?`Legacy selling rate (₹ per kWh${root.querySelector('[name="capacityKwh"]')?.value?` for ${root.querySelector('[name="capacityKwh"]').value} kWh inverter`:''})`
   :`Legacy selling rate (₹ per ${materialPricingUnit(selectedBasis)})`;
  root.querySelectorAll('[data-price-slab-unit]').forEach(element=>{element.textContent=`Unit selling rate (₹ per ${materialPricingUnit(selectedBasis)})`});
  const quantityPricing=root.querySelector('[data-material-quantity-pricing]');
  if(quantityPricing)quantityPricing.classList.toggle('hidden',selectedBasis==='inverter-capacity-kwh');
  const help=root.querySelector('[data-material-pricing-help]');
  if(help)help.textContent=selectedBasis==='cable-length-m'
   ?'Legacy package pricing only. Set a per-metre rate; cable BOM quantities are lengths in metres.'
   :selectedBasis==='earthing-node'
    ?'Legacy package pricing only. Set a per-node rate; earthing BOM quantities are node counts.'
    :selectedBasis==='mounting-height-pair'
     ?'Legacy package pricing only. This structure rate applies only to the entered north/south height pair and must match the selected structure.'
     :selectedBasis==='solar-capacity-kwp'
      ?'Legacy package pricing only. Set the panel capacity in kWp per item and a rate per kWp.'
      :selectedBasis==='inverter-capacity-kwh'
       ?'Legacy package pricing only. Set one rate per kWh for this exact inverter capacity. The rate is multiplied by the configured kWh; min/max quantity tiers do not apply.'
       :'Legacy package pricing only. Quantity-based BOM pricing uses the saved per-item rate.';
 };
 category.addEventListener('change',()=>{
  const options=materialPricingBasisOptions(category.value);
  basis.innerHTML=options.map(option=>`<option value="${esc(option.id)}">${esc(option.name)}</option>`).join('');
  basis.value=defaultMaterialPricingBasis(category.value);
  update()
 });
 basis.addEventListener('change',update);
 unitControl?.addEventListener('input',update);
 unitControl?.addEventListener('change',update);
 root.querySelector('[name="capacityKwh"]')?.addEventListener('input',update);
 update()
}
function materialPriceSlabsEditor(record){
 const slabs=Array.isArray(record.customerPriceSlabs)?record.customerPriceSlabs:[];
 return `<div class="full" data-material-quantity-pricing><div class="panel-title">Legacy quantity-based pricing</div><div class="panel-subtitle">Legacy package pricing only. A matching BOM quantity tier replaces the legacy default selling rate for the selected price basis.</div><input type="hidden" name="customerPriceSlabs" value="${esc(JSON.stringify(slabs))}"><div class="table-scroll"><table class="table quotation-inline-table"><thead><tr><th>Minimum quantity</th><th>Maximum quantity</th><th data-price-slab-unit>Unit selling rate (₹)</th><th></th></tr></thead><tbody data-price-slab-rows></tbody></table></div><button class="btn subtle" type="button" data-add-price-slab>+ Add price slab</button></div>`;
}
function inventoryPriceSlabsEditor(product){
 const slabs=Array.isArray(product.priceSlabs)?product.priceSlabs:[];
 return `<div class="full" data-inventory-price-slabs><div class="panel-title">Price slabs (panels / mounting structures)</div><div class="panel-subtitle">Set quantity ranges and a price per kW. Leave empty when this product has no slab pricing.</div><input type="hidden" name="priceSlabs" value="${esc(JSON.stringify(slabs))}"><div class="table-scroll"><table class="table quotation-inline-table"><thead><tr><th>Minimum quantity</th><th>Maximum quantity</th><th>Price per kW (₹)</th><th></th></tr></thead><tbody data-inventory-price-slab-rows></tbody></table></div><button class="btn subtle" type="button" data-add-inventory-price-slab>+ Add price slab</button></div>`;
}
function inventoryPriceSlabRows(slabs){
 return slabs.map((slab,index)=>`<tr><td><input type="number" min="0.01" step="any" data-inventory-price-slab-index="${index}" data-inventory-price-slab-field="minimumQuantity" aria-label="Minimum quantity for slab ${index+1}" value="${esc(slab.minimumQuantity??'')}"></td><td><input type="number" min="0.01" step="any" data-inventory-price-slab-index="${index}" data-inventory-price-slab-field="maximumQuantity" aria-label="Maximum quantity for slab ${index+1}" value="${esc(slab.maximumQuantity??'')}"></td><td><input type="number" min="0.01" step="0.01" data-inventory-price-slab-index="${index}" data-inventory-price-slab-field="pricePerKw" aria-label="Price per kW for slab ${index+1}" value="${esc(slab.pricePerKw??'')}"></td><td><button class="cell-action" type="button" data-remove-inventory-price-slab="${index}" aria-label="Remove slab ${index+1}">Remove</button></td></tr>`).join('');
}
function bindInventoryPriceSlabEditor(root,initialSlabs){
 const slabs=initialSlabs.map(slab=>({...slab})),list=root.querySelector('[data-inventory-price-slab-rows]'),field=root.querySelector('[name="priceSlabs"]');
 if(!list||!field)return;
 const render=()=>{field.value=JSON.stringify(slabs);list.innerHTML=inventoryPriceSlabRows(slabs)};
 list.addEventListener('input',event=>{const control=event.target.closest('[data-inventory-price-slab-field]');if(!control)return;slabs[Number(control.dataset.inventoryPriceSlabIndex)][control.dataset.inventoryPriceSlabField]=control.value;field.value=JSON.stringify(slabs)});
 list.addEventListener('click',event=>{const button=event.target.closest('[data-remove-inventory-price-slab]');if(!button)return;slabs.splice(Number(button.dataset.removeInventoryPriceSlab),1);render()});
 root.querySelector('[data-add-inventory-price-slab]').addEventListener('click',()=>{slabs.push({minimumQuantity:'',maximumQuantity:'',pricePerKw:''});render()});
 render()
}
function materialPriceSlabRows(slabs){
 return slabs.map((slab,index)=>`<tr><td><input type="number" min="0.01" step="any" data-price-slab-index="${index}" data-price-slab-field="minimumQuantity" aria-label="Minimum quantity for price slab ${index+1}" value="${esc(slab.minimumQuantity??'')}"></td><td><input type="number" min="0.01" step="any" data-price-slab-index="${index}" data-price-slab-field="maximumQuantity" aria-label="Maximum quantity for price slab ${index+1}" value="${esc(slab.maximumQuantity??'')}"></td><td><input type="number" min="0" step="0.01" data-price-slab-index="${index}" data-price-slab-field="unitPrice" aria-label="Unit selling price for slab ${index+1}" value="${esc(slab.unitPrice??'')}"></td><td><button class="cell-action" type="button" data-remove-price-slab="${index}" aria-label="Remove price slab ${index+1}">Remove</button></td></tr>`).join('')
}
function bomTemplateItemRows(items,products){
 return items.map((item,index)=>{
  const product=products.find(record=>record.id===item.productId);
  const productOptions=products.map(record=>`<option value="${esc(record.id)}" ${item.productId===record.id?'selected':''}>${esc(record.name)}${record.brand?` · ${esc(record.brand)}`:''} · ${esc(record.unit||'unit')} · ${money(record.unitRate)}</option>`).join('');
  return `<tr data-bom-template-index="${index}"><td><select data-bom-template-field="productId" aria-label="Inventory product for BOM item ${index+1}"><option value="">Select inventory product</option>${productOptions}</select>${product?`<small>${esc(product.category||'Product')}</small>`:''}</td><td><select data-bom-template-field="quantityMode" aria-label="Quantity method for BOM item ${index+1}"><option value="Fixed" ${item.quantityMode!=='Formula'?'selected':''}>Fixed</option><option value="Formula" ${item.quantityMode==='Formula'?'selected':''}>Formula</option></select></td><td><input type="number" min="0.01" step="any" data-bom-template-field="quantity" aria-label="Quantity for BOM item ${index+1}" value="${esc(item.quantity??'')}" ${item.quantityMode==='Formula'?'disabled':''}>${item.quantityMode==='Formula'?`<select data-bom-template-field="formula" aria-label="Quantity formula for BOM item ${index+1}">${['Panel Quantity','Actual Solar Capacity','Inverter Quantity','Battery Quantity'].map(formula=>`<option value="${formula}" ${item.formula===formula?'selected':''}>${formula}</option>`).join('')}</select>`:''}</td><td><select data-bom-template-field="mandatory" aria-label="Requirement for BOM item ${index+1}"><option value="true" ${item.mandatory!==false?'selected':''}>Required</option><option value="false" ${item.mandatory===false?'selected':''}>Optional</option></select></td><td><button class="cell-action" type="button" data-remove-bom-template-item="${index}" aria-label="Remove BOM item ${index+1}">Remove</button></td></tr>`
 }).join('')
}
function bomTemplateItemsEditor(sourceItems){
 const items=Array.isArray(sourceItems)?sourceItems:[];
 const products=(db.inventory||[]).filter(product=>product.id&&product.name&&product.status!=='Inactive');
 const rows=bomTemplateItemRows(items,products);
 return `<div class="full"><div class="panel-title">Inventory products</div><div class="panel-subtitle">Choose products from Inventory. Product name, unit, and rate are read from the inventory record; set a fixed or system-based quantity.</div><input type="hidden" name="items" value="${esc(JSON.stringify(items))}"><div class="table-scroll"><table class="table quotation-inline-table"><thead><tr><th>Product</th><th>Quantity method</th><th>Quantity / formula</th><th>Requirement</th><th></th></tr></thead><tbody data-bom-template-rows>${rows}</tbody></table></div>${products.length?'':'<p class="muted-small">Add products to Inventory before building a BOM.</p>'}<button class="btn subtle" type="button" data-add-bom-template-item ${products.length?'':'disabled'}>+ Add product</button></div>`;
}
function bindMaterialPriceSlabEditor(root,initialSlabs){
 const slabs=initialSlabs.map(slab=>({...slab})),list=root.querySelector('[data-price-slab-rows]'),field=root.querySelector('[name="customerPriceSlabs"]');
 if(!list||!field)return;
 const render=()=>{field.value=JSON.stringify(slabs);list.innerHTML=materialPriceSlabRows(slabs)};
 list.addEventListener('input',event=>{const control=event.target.closest('[data-price-slab-field]');if(!control)return;slabs[Number(control.dataset.priceSlabIndex)][control.dataset.priceSlabField]=control.value;field.value=JSON.stringify(slabs)});
 list.addEventListener('click',event=>{const button=event.target.closest('[data-remove-price-slab]');if(!button)return;slabs.splice(Number(button.dataset.removePriceSlab),1);render()});
 root.querySelector('[data-add-price-slab]').addEventListener('click',()=>{slabs.push({minimumQuantity:'',maximumQuantity:'',unitPrice:''});render()});
 render()
}
function bindBomTemplateItemsEditor(root,initialItems){
 const items=initialItems.map((item,index)=>({...item,id:item.id||`BOM-${Date.now().toString(36)}-${index+1}`,displayOrder:num(item.displayOrder)||index+1,quantityMode:item.quantityMode==='Formula'?'Formula':'Fixed',mandatory:item.mandatory!==false})),list=root.querySelector('[data-bom-template-rows]'),field=root.querySelector('[name="items"]');
 if(!list||!field)return;
 const products=(db.inventory||[]).filter(product=>product.id&&product.name&&product.status!=='Inactive'),render=()=>{field.value=JSON.stringify(items);list.innerHTML=bomTemplateItemRows(items,products)};
 const update=(control)=>{const index=Number(control.closest('[data-bom-template-index]').dataset.bomTemplateIndex),name=control.dataset.bomTemplateField,item=items[index];if(name==='mandatory')item[name]=control.value==='true';else if(name==='quantity')item[name]=control.value===''?'':num(control.value);else if(name==='productId'){item.productId=control.value;const product=products.find(record=>record.id===control.value);item.quantity=num(product?.quantityPerSystem)>0?num(product.quantityPerSystem):1}else item[name]=control.value};
 list.addEventListener('input',event=>{const control=event.target.closest('[data-bom-template-field]');if(!control)return;update(control);field.value=JSON.stringify(items)});
 list.addEventListener('change',event=>{const control=event.target.closest('[data-bom-template-field]');if(!control)return;update(control);if(['productId','quantityMode'].includes(control.dataset.bomTemplateField))render();else field.value=JSON.stringify(items)});
 list.addEventListener('click',event=>{const button=event.target.closest('[data-remove-bom-template-item]');if(!button)return;items.splice(Number(button.dataset.removeBomTemplateItem),1);render()});
 root.querySelector('[data-add-bom-template-item]').addEventListener('click',()=>{items.push({id:`BOM-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`,productId:'',quantityMode:'Fixed',quantity:1,mandatory:true,displayOrder:items.length+1});render()});
 render()
}
function renderDocumentationConfiguration(){
 if(!documentationEnabled()||!businessManager()){return '<div class="empty-state"><h2>Documentation configuration unavailable</h2><p>Enable the documentation feature for this tenant and sign in as the Business Owner.</p></div>'}
 const tabs='<button class="btn '+(documentationTab==='types'?'primary':'subtle')+'" type="button" data-documentation-tab="types">Document Master</button><button class="btn '+(documentationTab==='workflows'?'primary':'subtle')+'" type="button" data-documentation-tab="workflows">Workflow Templates</button><button class="btn '+(documentationTab==='generation'?'primary':'subtle')+'" type="button" data-documentation-tab="generation">Generation Templates</button><button class="btn '+(documentationTab==='preview'?'primary':'subtle')+'" type="button" data-documentation-tab="preview">Resolve Preview</button>';
 if(documentationTab==='types'){
  const types=matching(db.documentationTypes||[],item=>[item.code,item.name,item.category,item.source,item.sensitivity].join(' '));
  const rows=types.map(type=>`<tr><td><code>${esc(type.code)}</code></td><td>${esc(type.name)}</td><td>${esc(type.category)}</td><td>${esc((type.allowedMimeTypes||[]).join(', '))}</td><td>${esc(type.sensitivity)}</td><td>${esc(type.source)}</td><td>${type.active?'Active':'Archived'}</td><td><button class="cell-action" data-edit-document-type="${esc(type.id)}">Edit</button>${type.active?`<button class="cell-action" data-archive-document-type="${esc(type.id)}">Archive</button>`:''}</td></tr>`).join('');
  return `<div class="panel"><div class="panel-title">Documentation configuration</div><div class="config-tabs">${tabs}<button class="btn primary" type="button" data-new-document-type>+ Add document type</button></div></div><section class="panel"><div class="table-top"><div><div class="panel-title">Document Master</div><div class="panel-subtitle">Stable tenant codes and permitted file requirements.</div></div></div>${table(['Code','Name','Category','Allowed MIME types','Sensitivity','Source','Status','Action'],rows)}</section>`;
 }
 if(documentationTab==='preview'){
  return `<div class="panel"><div class="panel-title">Documentation configuration</div><div class="config-tabs">${tabs}</div></div>${renderDocumentationPreview()}`;
 }
 if(documentationTab==='generation'){
  const templates=matching(db.documentTemplates||[],item=>[item.name,item.documentTypeCode,item.locale,item.status].join(' '));
  const rows=templates.map(template=>`<tr><td>${esc(template.name)}</td><td><code>${esc(template.documentTypeCode)}</code></td><td>v${num(template.versionNo)}</td><td>${esc(template.locale||'en')}</td><td>${esc(template.status)}</td><td>${(template.fieldSchema||[]).length}</td><td>${template.status==='DRAFT'?`<button class="cell-action" data-edit-generation-template="${esc(template.id)}">Edit</button><button class="cell-action" data-publish-generation-template="${esc(template.id)}">Publish</button>`:`<button class="cell-action" data-clone-generation-template="${esc(template.id)}">Clone</button>`}</td></tr>`).join('');
  return `<div class="panel"><div class="panel-title">Documentation configuration</div><div class="config-tabs">${tabs}<button class="btn primary" type="button" data-new-generation-template>+ Add template</button></div></div><section class="panel"><div class="table-top"><div><div class="panel-title">Versioned generation templates</div><div class="panel-subtitle">Internal installer-generated documents only. Authority approvals, portal acknowledgements and certificates cannot be generated here.</div></div></div><div class="info-note">Templates use fixed allowlisted fields and inert markup. Generated output is previewed for browser print; production PDF storage is unavailable until a trusted backend and private file storage are deployed.</div>${table(['Template','Document type','Version','Locale','Status','Fields','Action'],rows)}</section>`;
 }
 const templates=matching(db.workflowTemplates||[],item=>[item.name,item.discomId,item.customerCategory,item.systemType,item.schemeCode,item.lifecycle].join(' '));
 const rows=templates.map(template=>{
  const rules=(db.workflowRules||[]).filter(rule=>rule.templateVersionId===template.id);
  return `<tr><td>${esc(template.name)}</td><td>v${num(template.version)}</td><td>${esc(template.lifecycle)}</td><td>${esc(template.discomId||'All DISCOMs')}</td><td>${esc(template.customerCategory||'Any')}</td><td>${esc(template.systemType||'Any')}</td><td>${esc(template.schemeCode||'Any')}</td><td>${esc(template.priority)}</td><td>${template.effectiveFrom||'—'}${template.effectiveTo?' → '+template.effectiveTo:''}</td><td>${rules.length}</td><td><button class="cell-action" data-edit-workflow="${esc(template.id)}">${template.lifecycle==='PUBLISHED'?'View':'Edit'}</button>${template.lifecycle==='DRAFT'?`<button class="cell-action" data-add-workflow-rule="${esc(template.id)}">Add rule</button><button class="cell-action" data-publish-workflow="${esc(template.id)}">Publish</button><button class="cell-action" data-clone-workflow="${esc(template.id)}">Clone</button>`:''}${template.lifecycle==='PUBLISHED'?`<button class="cell-action" data-clone-workflow="${esc(template.id)}">Clone</button><button class="cell-action" data-archive-workflow="${esc(template.id)}">Archive</button>`:''}</td></tr>`;
 }).join('');
 return `<div class="panel"><div class="panel-title">Documentation configuration</div><div class="config-tabs">${tabs}<button class="btn primary" type="button" data-new-workflow>+ Add workflow</button></div></div><section class="panel"><div class="table-top"><div><div class="panel-title">Workflow Templates</div><div class="panel-subtitle">Published versions are immutable. Clone to create a new draft version.</div></div></div>${table(['Name','Version','Lifecycle','DISCOM','Customer','System','Scheme','Priority','Effective','Rules','Action'],rows)}</section>`;
}
function openGenerationTemplate(existing=null,clone=false){
 if(!businessManager()){toast('Only a Business Owner can manage generation templates.',true);return}
 if(existing?.status==='PUBLISHED'&&!clone){toast('Published template versions are immutable. Clone to create a new draft.',true);return}
 const source=clone?{...existing,id:'',name:`${existing.name} copy`,versionNo:num(existing.versionNo)+1,status:'DRAFT'}:existing||{versionNo:1,status:'DRAFT',locale:'en',fieldSchema:[]};
 const docTypes=(db.documentationTypes||[]).filter(type=>type.active&&type.source==='GENERATED'&&GENERATABLE_DOCUMENT_CODES.includes(type.code));
 const fields=JSON.stringify(source.fieldSchema||[{path:'customer.name',requirement:'REQUIRED'},{path:'project.capacity_kw',requirement:'OPTIONAL'}],null,2);
 openModal(clone?'Clone generation template':'Create generation template','Use JSON field mappings with only approved paths and REQUIRED or OPTIONAL requirements.',`
 ${input('name','Template name',source.name||'','text',true)}
 ${select('documentTypeCode','Generated document type',docTypes.map(type=>({id:type.code,name:`${type.name} (${type.code})`})),source.documentTypeCode||'',true)}
 ${input('versionNo','Version',source.versionNo||1,'number',true)}
 ${input('locale','Locale',source.locale||'en','text',true)}
 ${textarea('templateMarkup','Template markup',source.templateMarkup||'<h1>Installation report</h1><p>{{customer.name}}</p><p>Capacity: {{project.capacity_kw}} kW</p>')}
 ${textarea('fieldSchema','Field schema JSON',fields)}
 `,async values=>{
  let fieldSchema;
  try{fieldSchema=JSON.parse(values.fieldSchema)}catch{throw Error('Field schema must be valid JSON.')}
  const docType=docTypes.find(type=>type.code===values.documentTypeCode);
  const record={...(clone?{}:existing||{}),name:values.name,documentTypeCode:values.documentTypeCode,documentTypeId:docType?.id||'',versionNo:num(values.versionNo),locale:values.locale,templateMarkup:values.templateMarkup,fieldSchema,status:'DRAFT',tenantId:tenantId(),assignedTo:uid(),updatedAt:stamp(),updatedBy:uid()};
  validateDocumentTemplate(record,docType);
  if(!existing||clone){record.createdAt=stamp();record.createdBy=uid()}
  await writeRecord('documentTemplates',record,clone?'':existing?.id);
  toast(clone?'Generation template cloned.':'Generation template draft saved.');
  await refresh();
 });
}
function renderDocumentationPreview(){
 const state=window.__documentationPreviewState||{state:'Tamil Nadu',discomId:'TANGEDCO',customerCategory:'Residential',systemType:'On-grid',schemeCode:'PM_SURYA_GHAR',capacityKw:3};
 const resolution=resolveWorkflowTemplate(db.workflowTemplates||[],state,today());
 const template=resolution.template;
 const rules=template?(db.workflowRules||[]).filter(rule=>rule.templateVersionId===template.id).sort((a,b)=>num(a.sortOrder)-num(b.sortOrder)):[];
 const reasonRows=rules.map(rule=>{
  const evaluation=evaluateRuleCondition(rule,state);
  const documentType=(db.documentationTypes||[]).find(type=>type.id===rule.documentTypeId);
  return `<tr><td>${esc(rule.stageCode)}</td><td>${esc(documentType?.name||rule.documentTypeId)}</td><td>${esc(rule.requirement)}</td><td>${evaluation.matches===null?'NEEDS_CONFIGURATION':evaluation.matches?'APPLICABLE':'NOT APPLICABLE'}</td><td>${esc(evaluation.reason)}</td></tr>`;
 }).join('');
 return `<section class="panel"><div class="panel-title">Resolve template preview</div><div class="grid four">${input('previewState','State',state.state)}${input('previewDiscom','DISCOM',state.discomId)}${select('previewCustomerCategory','Customer category',['Residential','Commercial','Industrial','Agricultural'],state.customerCategory)}${select('previewSystemType','System type',['On-grid','Off-grid','Hybrid'],state.systemType)}${input('previewSchemeCode','Scheme code',state.schemeCode)}${input('previewCapacityKw','Capacity (kW)',state.capacityKw,'number')}</div><div class="head-actions" style="margin-top:12px"><button class="btn primary" type="button" data-run-documentation-preview>Resolve preview</button></div><div class="info-note"><strong>${esc(resolution.status)}</strong> · ${esc(resolution.reason)}${template?` · Template: ${esc(template.name)} v${num(template.version)}`:''}</div>${table(['Stage','Document','Requirement','Result','Reason'],reasonRows||'<tr><td colspan="5">No resolved rules.</td></tr>')}</section>`;
}
function openDocumentType(existing=null){
 if(!businessManager()){toast('Only a Business Owner can configure documentation.',true);return}
 const source=existing||{category:'Customer',source:'UPLOAD',allowedMimeTypes:['application/pdf','image/jpeg','image/png'],maxBytes:10485760,sensitivity:'NORMAL',active:true};
 openModal(existing?'Edit document type':'Create document type','Document codes are stable and archived types remain readable in history.',`
 ${input('code','Stable code',source.code||'','text',true)}
 ${input('name','Name',source.name||'','text',true)}
 ${textarea('description','Description',source.description||'')}
 ${select('category','Category',DOCUMENT_CATEGORIES,source.category||'Customer')}
 ${input('allowedMimeTypes','Allowed MIME types',(source.allowedMimeTypes||[]).join(', '),'text',true)}
 ${input('maxBytes','Maximum bytes',source.maxBytes||10485760,'number',true)}
 ${select('sensitivity','Sensitivity',DOCUMENT_SENSITIVITY,source.sensitivity||'NORMAL')}
 ${select('source','Source',DOCUMENT_SOURCES,source.source||'UPLOAD')}
 ${select('active','Status',['true','false'],String(source.active!==false))}
 `,async values=>{
  const record={...(existing||{}),code:values.code,name:values.name,description:values.description,category:values.category,allowedMimeTypes:values.allowedMimeTypes.split(',').map(value=>value.trim()).filter(Boolean),maxBytes:num(values.maxBytes),sensitivity:values.sensitivity,source:values.source,active:values.active==='true',tenantId:tenantId(),updatedAt:stamp(),updatedBy:uid()};
  validateDocumentType({...record,id:existing?.id},db.documentationTypes||[]);
  if(!existing){record.createdAt=stamp();record.createdBy=uid()}
  await writeRecord('documentationTypes',record,existing?.id);
  toast(existing?'Document type updated.':'Document type created.');
  await refresh();render();
 });
}
function openWorkflowTemplate(existing=null,clone=false){
 if(!businessManager()){toast('Only a Business Owner can configure workflows.',true);return}
 const source=clone?{...existing,id:'',name:`${existing?.name||'Workflow'} copy`,version:num(existing?.version||1)+1,lifecycle:'DRAFT',effectiveFrom:'',effectiveTo:''}:existing||{version:1,lifecycle:'DRAFT',priority:0,isTenantDefault:false};
 if(existing?.lifecycle==='PUBLISHED'&&!clone){
  openModal(`Workflow ${source.name} v${source.version}`,'Published versions are immutable. Archive or clone this version.',`<div class="info-note">${table(['Lifecycle','DISCOM','Customer','System','Scheme','Priority','Effective'],`<tr><td>${esc(source.lifecycle)}</td><td>${esc(source.discomId||'All')}</td><td>${esc(source.customerCategory||'Any')}</td><td>${esc(source.systemType||'Any')}</td><td>${esc(source.schemeCode||'Any')}</td><td>${esc(source.priority)}</td><td>${esc(source.effectiveFrom||'—')} - ${esc(source.effectiveTo||'—')}</td></tr>`)} </div>`,async()=>{},null);
  return;
 }
 openModal(clone?'Clone workflow':'Create or edit workflow','Draft rules use whitelisted project fields and do not execute code.',`
 ${input('name','Name',source.name||'','text',true)}
 ${input('version','Version',source.version||1,'number',true)}
 ${select('lifecycle','Lifecycle',WORKFLOW_LIFECYCLES,source.lifecycle||'DRAFT')}
 ${input('discomId','DISCOM ID (optional)',source.discomId||'')}
 ${select('customerCategory','Customer category',['','Residential','Commercial','Industrial','Agricultural'],source.customerCategory||'')}
 ${select('systemType','System type',['','On-grid','Off-grid','Hybrid'],source.systemType||'')}
 ${input('schemeCode','Scheme code (optional)',source.schemeCode||'')}
 ${input('minCapacityKw','Minimum capacity kW',source.minCapacityKw??'','number')}
 ${input('maxCapacityKw','Maximum capacity kW',source.maxCapacityKw??'','number')}
 ${input('priority','Priority',source.priority||0,'number',true)}
 ${select('isTenantDefault','Explicit tenant default',['false','true'],String(source.isTenantDefault===true))}
 ${input('effectiveFrom','Effective from',source.effectiveFrom||'','date')}
 ${input('effectiveTo','Effective to',source.effectiveTo||'','date')}
 `,async values=>{
  const record={...(clone?{}:existing||{}),name:values.name,version:num(values.version),lifecycle:values.lifecycle,discomId:values.discomId.trim(),customerCategory:values.customerCategory,systemType:values.systemType,schemeCode:values.schemeCode.trim(),minCapacityKw:values.minCapacityKw===''?null:num(values.minCapacityKw),maxCapacityKw:values.maxCapacityKw===''?null:num(values.maxCapacityKw),priority:num(values.priority),isTenantDefault:values.isTenantDefault==='true',effectiveFrom:values.effectiveFrom,effectiveTo:values.effectiveTo,tenantId:tenantId(),updatedAt:stamp(),updatedBy:uid()};
  validateWorkflowTemplate(record,db.workflowTemplates||[]);
  if(record.lifecycle==='PUBLISHED'&&!(db.workflowRules||[]).some(rule=>rule.templateVersionId===existing?.id))throw Error('Add at least one workflow rule before publishing.');
  if(record.lifecycle==='PUBLISHED'&&record.effectiveFrom=== '')throw Error('Published workflows require an effective-from date.');
  if(!existing||clone){record.createdAt=stamp();record.createdBy=uid()}
  await writeRecord('workflowTemplates',record,clone?'':existing?.id);
  if(clone&&(source.id||existing)){const newId=db.workflowTemplates.find(item=>item.name===record.name&&item.createdBy===uid())?.id;void newId}
  toast(clone?'Workflow draft cloned.':'Workflow draft saved.');
  await refresh();render();
 });
}
function openWorkflowRule(template){
 if(!businessManager()){toast('Only a Business Owner can configure workflow rules.',true);return}
 if(template.lifecycle==='PUBLISHED'){toast('Published workflow rules are immutable. Clone the workflow to create a draft.',true);return}
 openModal('Create workflow rule','Rules use only whitelisted project fields and the selected document type.',`
 ${select('documentTypeId','Document type',(db.documentationTypes||[]).filter(type=>type.active).map(type=>({id:type.id,name:type.name+' ('+type.code+')'})),'',true)}
 ${select('stageCode','Lifecycle stage',RULE_STAGES,'')}
 ${select('requirement','Requirement',RULE_REQUIREMENTS,'REQUIRED')}
 ${select('operator','Condition operator',['','equals','in','range','isKnown'],'')}
 ${input('conditionField','Condition field','')}
 ${input('conditionValue','Condition value','')}
 ${select('assignedRole','Assigned role',RULE_ASSIGNED_ROLES,'documentation_executive')}
 ${select('reviewRequired','Review required',['true','false'],'true')}
 ${input('dueOffsetDays','Due offset days',0,'number',true)}
 ${input('anchorEvent','Anchor event','PROJECT_CREATED','text',true)}
 ${input('sortOrder','Sort order',10,'number',true)}
 ${select('allowWaiver','Allow waiver',['false','true'],'false')}
 ${select('allowMultiple','Allow multiple',['false','true'],'false')}
 `,async values=>{
  let condition=null;
  if(values.operator){
   let parsed=values.conditionValue;
   if(values.operator==='in')parsed=values.conditionValue.split(',').map(value=>value.trim()).filter(Boolean);
   if(values.operator==='range'){const parts=values.conditionValue.split(',').map(value=>num(value.trim()));if(parts.length!==2)throw Error('Range value must be minimum,maximum.');parsed=parts}
   condition={field:values.conditionField,operator:values.operator,value:parsed};
  }
  const record={templateVersionId:template.id,documentTypeId:values.documentTypeId,stageCode:values.stageCode,requirement:values.requirement,condition,assignedRole:values.assignedRole,reviewRequired:values.reviewRequired==='true',dueOffsetDays:num(values.dueOffsetDays),anchorEvent:values.anchorEvent,sortOrder:num(values.sortOrder),allowWaiver:values.allowWaiver==='true',allowMultiple:values.allowMultiple==='true',tenantId:tenantId(),createdAt:stamp(),updatedAt:stamp(),createdBy:uid(),updatedBy:uid()};
  validateWorkflowRule(record);
  await writeRecord('workflowRules',record,'');
  toast('Workflow rule added.');
  await refresh();render();
 });
}
function renderQuotationConfiguration(){
 const group=CONFIGURATION_GROUPS.find(item=>item.id===quotationConfigTab)||CONFIGURATION_GROUPS[1];
 quotationConfigTab=group.id;
 const stepTitles={materialMaster:'01 Material Master',systemConfigurations:'02 System Configuration',structureConfigurations:'03 Mounting Structures',bomTemplates:'04 BOM Templates',solarPackages:'05 Packages & Pricing',commercialSettings:'06 Commercial Settings'};
 const tabs=CONFIGURATION_GROUPS.map(item=>`<button class="btn ${item.id===group.id?'primary':'subtle'}" type="button" data-config-tab="${item.id}">${stepTitles[item.id]}</button>`).join('');
 const renderModule=collection=>{
  const module=QUOTATION_CONFIG_MODULES.find(item=>item.collection===collection),records=matching(db[collection]||[],item=>module.columns.map(field=>item[field]??'').join(' ')),canManage=canManageQuotationConfig(collection),currentPackages=collection==='solarPackages'?new Map(activeSolarPackages().map(item=>[item.id,item])):null;
  const addLabel=collection==='solarPackages'?'package':module.title.replace(/s$/,'');
  const actions=canManage?`<button class="btn subtle" type="button" data-new-quotation-config="${collection}">+ Add ${esc(addLabel)}</button>${collection==='customerPriceBooks'?'<button class="btn subtle" type="button" data-export-pricebook>Export CSV</button><button class="btn subtle" type="button" data-pricebook-bulk>Bulk update</button><label class="btn subtle quote-logo-upload">Import CSV<input type="file" data-import-pricebook accept=".csv,text/csv"></label>':''}${collection==='solarPackages'?'<button class="btn subtle" type="button" data-export-solar-packages>Export CSV</button><label class="btn subtle quote-logo-upload">Import CSV<input type="file" data-import-solar-packages accept=".csv,text/csv"></label>':''}`:'<span class="muted-small">Read only · configuration changes are restricted by role</span>';
  const headers=[...module.columns.map(field=>collection==='materialMaster'&&field==='quotationUnitPrice'?'New generator price / unit':collection==='materialMaster'&&field==='customerUnitPrice'?'Legacy rate / basis':field.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./,letter=>letter.toUpperCase())),'Action'];
  const body=records.map(record=>`<tr>${module.columns.map(field=>`<td>${field==='status'?tag(record[field]||'Draft'):field==='quotationUnitPrice'&&collection==='materialMaster'?num(record[field])>0?`${money(record[field])} / ${esc(quotationMaterialUnit(record))}`:'Not configured':field==='customerUnitPrice'&&collection==='materialMaster'?`${money(record[field])} / ${esc(materialPricingUnit(record.pricingBasis||'unit'))}`:field==='customerSellingPrice'?collection==='solarPackages'&&record.pricingMethod===SOLAR_PACKAGE_PRICING_METHODS[0]?(currentPackages.has(record.id)?money(currentPackages.get(record.id).customerSellingPrice):'—'):money(record[field]):esc(Array.isArray(record[field])?record[field].length+' configured':record[field]??'—')}</td>`).join('')}<td>${canManage?`${['bomTemplates','solarPackages'].includes(collection)?`<button class="cell-action" data-clone-quotation-config="${collection}" data-id="${esc(record.id)}">Duplicate</button>`:''}<button class="cell-action" data-edit-quotation-config="${collection}" data-id="${esc(record.id)}">Update</button>`:'Read only'}</td></tr>`).join('');
  return `<section class="panel"><div class="table-top"><div><div class="panel-title">${esc(module.title)} <span class="muted-small">(${records.length})</span></div><div class="panel-subtitle">${collection==='solarPackages'?'Each package links its capacity, materials, scope, customer price and GST for one-step quotation selection.':'Active records are available to quotation creation; draft and inactive entries are not used.'}</div></div><div class="head-actions">${actions}</div></div>${table(headers,body)}</section>`;
 };
 let content='';
 if(group.id==='materialMaster')content=`<div class="info-note">Manage equipment and installation services in one catalogue. Set the new generator's price per panel for PV modules and per material unit for every other item. These rates are independent of legacy package prices and price bases; enter approved rates before creating a preview quotation.</div>${renderModule('materialCategories')}${renderModule('materialMaster')}`;
 else if(group.id==='systemConfigurations')content=`<div class="info-note">Configure system type, nominal inverter capacity, panel wattage/count, actual DC capacity, phase and battery mapping independently. Panel-count examples are defaults only; verify inverter, string and grid compatibility before approval.</div>${renderModule('systemConfigurations')}`;
 else if(group.id==='structureConfigurations')content=`<div class="info-note">Configure structure scope and north/south heights. Reference dimensions (standard 4/2.5 ft; high-raised 8.5/7 ft) are illustrative only and do not replace site survey or engineering approval.</div>${renderModule('structureConfigurations')}`;
 else if(group.id==='bomTemplates')content=`<div class="info-note">Build reusable BOMs from Inventory products and set fixed or system-based quantities. Product names, units and rates come from Inventory. Confirm protection equipment and cable sizing with engineering before quoting.</div>${renderModule('bomTemplates')}`;
 else if(group.id==='solarPackages')content=`<div class="info-note">Create packages with a reusable Bill of Materials. Choose automatic pricing from BOM selling rates or set a fixed customer price; existing packages without a pricing method remain fixed-price.</div>${renderModule('solarPackages')}${renderModule('kitCategories')}${renderModule('customerPriceBooks')}${renderSolarKitsPanel()}${renderModule('optionalUpgrades')}`;
 else content=`<div class="info-note">Configure GST, subsidy eligibility, payment milestones, quotation validity and customer-facing terms. Confirm statutory and scheme requirements before activating settings.</div>${group.modules.map(renderModule).join('')}`;
 return `<div class="panel"><div class="panel-title">Quotation configuration</div><div class="panel-subtitle">Set up materials, package pricing and commercial defaults, then create a customer quotation. Configuration changes are tenant-specific and included in quotation audit history.</div><div class="config-tabs">${tabs}<button class="btn primary" type="button" data-start-quotation>04 Create Quotation →</button></div></div>${content}`;
}
function renderBomTemplatesPage(){
 const products=new Map((db.inventory||[]).map(record=>[record.id,record]));
 const records=matching(db.bomTemplates||[],record=>[record.name,...(record.items||[]).map(item=>products.get(item.productId)?.name||'')].join(' '));
 const canManage=canManageQuotationConfig('bomTemplates');
 const rows=records.map(record=>{
  const items=Array.isArray(record.items)?record.items:[],legacy=items.some(item=>!item.productId||!products.has(item.productId));
  const productNames=items.filter(item=>item.productId&&products.has(item.productId)).map(item=>products.get(item.productId).name);
  return `<tr><td><strong>${esc(record.name)}</strong>${legacy?'<small>Legacy setup · recreate with inventory products</small>':''}</td><td>${productNames.length?productNames.map(esc).join('<br>'):'—'}</td><td>${items.length}</td><td>${tag(legacy?'Legacy':record.status||'Draft')}</td><td>${canManage?`${legacy?'':`<button class="cell-action" data-edit-quotation-config="bomTemplates" data-id="${esc(record.id)}">Update</button>`}<button class="cell-action" data-delete-bom-template="${esc(record.id)}">Delete</button>`:'Read only'}</td></tr>`
 }).join('');
 const actions=canManage?`<button class="btn subtle" type="button" data-new-quotation-config="bomTemplates">+ Add BOM template</button>${db.bomTemplates?.length?'<button class="btn subtle" type="button" data-clear-bom-templates>Clear existing templates</button>':''}`:'<span class="muted-small">Read only · BOM changes are restricted to the Business Owner</span>';
 return `<div class="info-note">Create a BOM by selecting products from Inventory and setting quantities. Active templates are selectable in the Quotation Generator; product UOMs and rates are taken from Inventory.</div><div class="panel"><div class="table-top"><div><div class="panel-title">BOM Templates <span class="muted-small">(${records.length})</span></div><div class="panel-subtitle">Templates contain only inventory products and their quantity rules.</div></div><div class="head-actions">${actions}</div></div>${table(['Template','Inventory products','Items','Status','Action'],rows)}</div>`
}
async function removeBomTemplate(record){
 if(!record||!canManageQuotationConfig('bomTemplates'))throw Error('You do not have permission to delete this BOM template.');
 if(isDemo){db.bomTemplates=(db.bomTemplates||[]).filter(item=>item.id!==record.id);saveDemo()}
 else{await fb.api.deleteDoc(fb.api.doc(fb.store,'bomTemplates',record.id));db.bomTemplates=(db.bomTemplates||[]).filter(item=>item.id!==record.id)}
 await createHistory({recordType:'quotationConfig',recordId:record.id,event:'BOM template deleted',comment:`Deleted BOM template ${record.name||record.id}`})
}
async function clearBomTemplates(){
 const records=[...(db.bomTemplates||[])];
 if(!records.length)return;
 if(!canManageQuotationConfig('bomTemplates'))throw Error('You do not have permission to delete BOM templates.');
 if(!confirm(`Delete all ${records.length} BOM templates? This cannot be undone.`))return;
 let deleted=0;
 try{for(const record of records){await removeBomTemplate(record);deleted++}}
 catch(error){throw Error(`Deleted ${deleted} of ${records.length} BOM templates. ${error.message||error}`)}
 toast(`Deleted ${deleted} BOM templates.`);
 render();showApp()
}
function downloadPriceBookCsv(){
 const fields=['id',...QUOTATION_CONFIG_MODULES.find(module=>module.collection==='customerPriceBooks').fields.map(field=>field[0])];
 const rows=(db.customerPriceBooks||[]).map(record=>fields.map(field=>Array.isArray(record[field])?JSON.stringify(record[field]):record[field]??''));
 const csv=[fields,...rows].map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})),link=document.createElement('a');
 link.href=url;link.download=`MySolarDesk_Customer_Price_Book_${today()}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),500);
}
function parseCsvGrid(source){
 const rows=[];let row=[],value='',quoted=false;
 for(let index=0;index<source.length;index++){
  const character=source[index];
  if(quoted&&character==='"'&&source[index+1]==='"'){value+='"';index++}
  else if(character==='"')quoted=!quoted;
  else if(character===','&&!quoted){row.push(value);value=''}
  else if((character==='\n'||character==='\r')&&!quoted){if(character==='\r'&&source[index+1]==='\n')index++;row.push(value);if(row.some(cell=>cell.trim()))rows.push(row);row=[];value=''}
  else value+=character;
 }
 if(quoted)throw Error('The price-book CSV contains an unclosed quoted field.');
 if(value||row.length){row.push(value);if(row.some(cell=>cell.trim()))rows.push(row)}
 return rows;
}
function openPriceBookBulkUpdate(){
 if(!canManageQuotationConfig('customerPriceBooks')){toast('You do not have permission to change customer prices.',true);return}
 const active=(db.customerPriceBooks||[]).filter(record=>record.status==='Active');
 if(!active.length){toast('There are no active customer prices to update.',true);return}
 openModal('Bulk update customer prices',`This creates ${active.length} new effective-dated price entries and preserves the current prices in audit history.`,`${select('operation','Update method',['Fixed amount','Percentage'], 'Percentage')}${input('adjustment','Adjustment value',0,'number',true,'step="0.01"')}`,async values=>{
  const amount=Number(values.adjustment);if(!Number.isFinite(amount))throw Error('Enter a valid price adjustment.');
  const updates=active.map(record=>{
   const next={...record};
   const adjust=value=>Math.round((num(value)+(values.operation==='Percentage'?num(value)*amount/100:amount)+Number.EPSILON)*100)/100;
   if(record.pricingMethod==='Fixed Package Pricing')next.customerSellingPrice=adjust(record.customerSellingPrice);
   else if(record.pricingMethod==='Per kWp Pricing')next.pricePerKw=adjust(record.pricePerKw);
   else next.capacitySlabs=(record.capacitySlabs||[]).map(slab=>({...slab,pricePerKw:adjust(slab.pricePerKw)}));
   const rates=record.pricingMethod==='Fixed Package Pricing'?[next.customerSellingPrice]:record.pricingMethod==='Per kWp Pricing'?[next.pricePerKw]:(next.capacitySlabs||[]).map(slab=>slab.pricePerKw);
   if(rates.some(rate=>!Number.isFinite(rate)||rate<=0))throw Error(`The adjustment would make ${record.name} invalid; no prices were changed.`);
   return {record,next}
  });
  const startsOn=isoOffset(1);
  for(const {record,next} of updates){
   const closed={...record,status:'Inactive',effectiveTo:today(),updatedAt:stamp(),updatedBy:uid()};
   await writeRecord('customerPriceBooks',closed,record.id);
   delete next.id;
   next.effectiveFrom=startsOn;
   next.effectiveTo=record.effectiveTo&&record.effectiveTo>today()?record.effectiveTo:'';
   next.createdAt=stamp();next.createdBy=uid();next.updatedAt=stamp();next.updatedBy=uid();
   await writeRecord('customerPriceBooks',next);
  }
 });
}
async function importPriceBookCsv(file){
 if(!canManageQuotationConfig('customerPriceBooks'))throw Error('You do not have permission to import customer prices.');
 if(!file||file.size>2*1024*1024)throw Error('Choose a customer price CSV smaller than 2 MB.');
 const rows=parseCsvGrid(await file.text()),headers=(rows.shift()||[]).map(value=>value.trim());
 if(!headers.includes('name')||!headers.includes('pricingMethod')||!headers.includes('kitCategoryId')||!headers.includes('systemConfigurationId'))throw Error('CSV headers must include name, pricingMethod, kitCategoryId and systemConfigurationId.');
 if(!rows.length||rows.length>250)throw Error('Import between 1 and 250 price rows at a time.');
 const fields=QUOTATION_CONFIG_MODULES.find(module=>module.collection==='customerPriceBooks').fields;
 const records=rows.map(row=>{
  const values=Object.fromEntries(headers.map((header,index)=>[header,row[index]||''])),record={};
  for(const [name,,type] of fields){
   if(type==='json'){try{record[name]=JSON.parse(values[name]||'[]')}catch{throw Error(`Invalid JSON in ${name} for ${values.name||'a price row'}.`)}}
   else if(type==='number')record[name]=values[name]===''?'':Number(values[name]);
   else record[name]=String(values[name]||'').trim();
  }
  record.status=record.status||'Draft';
  return {id:values.id||'',record:validateQuotationConfiguration('customerPriceBooks',record,values.id||'')};
 });
 const preview=records.slice(0,8).map(item=>`${item.record.name} · ${item.record.pricingMethod} · ${item.record.status}`).join('\n');
 openModal('Review customer price import',`${records.length} rows validated. Confirm to import; existing IDs will be updated.`,`${textarea('importPreview','Validated price entries',preview)}<p class="full muted-small">The preview shows the first eight entries. Import is limited to 250 rows per batch.</p>`,async()=>{
  let saved=0;
  try{for(const item of records){item.record.shared=true;item.record.assignedTo=uid();item.record.updatedAt=stamp();item.record.updatedBy=uid();if(!item.id){item.record.createdAt=stamp();item.record.createdBy=uid()}await writeRecord('customerPriceBooks',item.record,item.id||'');saved++}}
  catch(error){throw Error(`Import stopped after ${saved} of ${records.length} entries. ${error.message||error}`)}
 });
}
function downloadSolarPackagesCsv(){
 const fields=['id',...QUOTATION_CONFIG_MODULES.find(module=>module.collection==='solarPackages').fields.map(field=>field[0])],rows=(db.solarPackages||[]).map(record=>fields.map(field=>record[field]??''));
 const csv=[fields,...rows].map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})),link=document.createElement('a');
 link.href=url;link.download=`MySolarDesk_Solar_Packages_${today()}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),500)
}
async function importSolarPackagesCsv(file){
 if(!canManageQuotationConfig('solarPackages'))throw Error('Only authorized managers can import solar packages.');
 if(!file||file.size>2*1024*1024)throw Error('Choose a solar package CSV smaller than 2 MB.');
 const rows=parseCsvGrid(await file.text()),headers=(rows.shift()||[]).map(value=>value.trim()),required=['name','kitCategoryId','systemConfigurationId','structureConfigurationId','bomTemplateId','customerSellingPrice','gstProfileId','gstInclusion'];
 if(required.some(header=>!headers.includes(header)))throw Error(`CSV headers must include ${required.join(', ')}.`);
 if(!rows.length||rows.length>250)throw Error('Import between 1 and 250 solar packages at a time.');
 const records=rows.map(row=>{
  const values=Object.fromEntries(headers.map((header,index)=>[header,row[index]||''])),record={};
  for(const [name,,type] of QUOTATION_CONFIG_MODULES.find(module=>module.collection==='solarPackages').fields){
   if(type==='number')record[name]=values[name]===''?'':num(values[name]);
   else record[name]=String(values[name]||'').trim();
  }
  record.status=record.status||'Draft';
  const id=values.id||'',existing=db.solarPackages.find(item=>item.id===id);
  if(existing&&existing.status!=='Draft'){
   const lockedFields=['kitCategoryId','systemConfigurationId','structureConfigurationId','bomTemplateId','customerSellingPrice','pricingMethod','markupPercent','marginPercent','ratePerKw','capacityBasis','allowBelowCost','belowCostReason','gstProfileId','gstInclusion','effectiveFrom'];
   if(lockedFields.some(field=>JSON.stringify(record[field]??'')!==JSON.stringify(existing[field]??'')))throw Error(`Package ${existing.name} has already been activated. Duplicate it to create a new effective-dated version; only status and end date may be updated.`);
  }
  return{id,record:validateQuotationConfiguration('solarPackages',record,id)}
 });
 const preview=records.slice(0,8).map(item=>`${item.record.name} · ${money(item.record.customerSellingPrice)} · ${item.record.status}`).join('\n');
 openModal('Review solar package import',`${records.length} rows validated. Confirm to import; existing IDs will be updated. Linked BOMs, systems, structures and GST profiles must already exist.`,`${textarea('packageImportPreview','Validated package entries',preview)}<p class="full muted-small">The preview shows the first eight entries. Import is limited to 250 rows per batch.</p>`,async()=>{
  let saved=0;
  try{for(const item of records){item.record.shared=true;item.record.assignedTo=uid();item.record.updatedAt=stamp();item.record.updatedBy=uid();if(!item.id){item.record.createdAt=stamp();item.record.createdBy=uid()}await writeRecord('solarPackages',item.record,item.id);saved++}}
  catch(error){throw Error(`Import stopped after ${saved} of ${records.length} packages. ${error.message||error}`)}
 });
}
function configDuplicatePriceExists(record,existingId){
 const keys=['kitCategoryId','systemConfigurationId','systemType','panelClassification','phase','batteryConfiguration','structureConfigurationId','supplyScope'];
 const start=record.effectiveFrom||'',end=record.effectiveTo||'9999-12-31';
 return (db.customerPriceBooks||[]).some(other=>other.id!==existingId&&other.status==='Active'&&record.status==='Active'
  &&keys.every(key=>String(other[key]||'')===String(record[key]||''))
  &&(other.effectiveTo||'9999-12-31')>=start&&(record.effectiveTo||'9999-12-31')>=(other.effectiveFrom||''));
}
function validateQuotationConfiguration(collection,record,existingId){
  if(collection==='materialMaster'){
   record.productCategory=['Solar PV Module','On-grid Inverter','Hybrid Inverter'].includes(record.materialCategory)
    ?(['Budget','Standard','Premium'].includes(record.productCategory)?record.productCategory:'Standard')
    :'Standard';
   record.pricingBasis=record.pricingBasis||defaultMaterialPricingBasis(record.materialCategory);
   const validPricingBases=[defaultMaterialPricingBasis(record.materialCategory),'unit'];
   if(!validPricingBases.includes(record.pricingBasis))throw Error('Choose a price basis that matches the material category.');
   for(const [field,label] of [['quotationUnitPrice','New generator unit selling price'],['customerUnitPrice','Legacy selling price'],['purchaseCost','Purchase cost']]){
    if(record[field]!==''&&(!Number.isFinite(num(record[field]))||num(record[field])<0))throw Error(`${label} must be a non-negative amount.`);
   }
   for(const [field,label] of [['capacityKwp','Panel capacity'],['capacityKwh','Inverter capacity'],['northHeight','North-side height'],['southHeight','South-side height']]){
    if(record[field]!==''&&(!Number.isFinite(num(record[field]))||num(record[field])<=0))throw Error(`${label} must be greater than zero.`);
   }
   if(record.pricingBasis==='inverter-capacity-kwh')record.customerPriceSlabs=[];
   else{
    if(!Array.isArray(record.customerPriceSlabs))record.customerPriceSlabs=[];
    record.customerPriceSlabs=record.customerPriceSlabs.slice().sort((a,b)=>num(a.minimumQuantity)-num(b.minimumQuantity));
    for(let index=0;index<record.customerPriceSlabs.length;index++){
     const slab=record.customerPriceSlabs[index];
     if(!Number.isFinite(num(slab.minimumQuantity))||!Number.isFinite(num(slab.maximumQuantity))||!Number.isFinite(num(slab.unitPrice))||num(slab.minimumQuantity)<=0||num(slab.maximumQuantity)<num(slab.minimumQuantity)||num(slab.unitPrice)<=0||index&&num(slab.minimumQuantity)<=num(record.customerPriceSlabs[index-1].maximumQuantity))throw Error('Quantity price slabs need positive, non-overlapping quantity ranges and unit prices.');
     slab.minimumQuantity=num(slab.minimumQuantity);slab.maximumQuantity=num(slab.maximumQuantity);slab.unitPrice=num(slab.unitPrice)
    }
   }
   const hasSellingPrice=num(record.customerUnitPrice)>0||record.customerPriceSlabs.some(slab=>num(slab.unitPrice)>0);
   if(hasSellingPrice&&record.pricingBasis==='solar-capacity-kwp'&&num(record.capacityKwp)<=0)throw Error('Enter the panel capacity in kWp before setting a selling rate.');
   if(hasSellingPrice&&record.pricingBasis==='inverter-capacity-kwh'&&num(record.capacityKwh)<=0)throw Error('Enter the inverter capacity in kWh before setting a selling rate.');
   if(hasSellingPrice&&record.pricingBasis==='mounting-height-pair'){
    if(num(record.northHeight)<=0||num(record.southHeight)<=0||!['ft','m'].includes(String(record.heightUnit||'').trim().toLowerCase()))throw Error('Enter both mounting heights and choose ft or m before setting a selling rate.');
   }
   if(hasSellingPrice&&record.pricingBasis==='cable-length-m'&&!['m','meter','meters','metre','metres'].includes(String(record.uom||'').trim().toLowerCase()))throw Error('Use a meter-based unit for cable pricing.');
   if(hasSellingPrice&&record.pricingBasis==='earthing-node'&&!['no','nos','node','nodes','pc','pcs','piece','pieces','unit','units'].includes(String(record.uom||'').trim().toLowerCase().replace(/\./g,'')))throw Error('Use a count-based unit for earthing node pricing.');
  }
 if(collection==='systemConfigurations'){
  if(num(record.nominalCapacityKw)<=0||num(record.panelWattageWp)<=0||!Number.isInteger(num(record.panelQuantity))||num(record.panelQuantity)<=0||num(record.inverterCapacityKw)<=0||!Number.isInteger(num(record.inverterQuantity))||num(record.inverterQuantity)<=0)throw Error('System configurations need positive capacities and whole panel/inverter quantities.');
  if(record.systemType==='On-grid'&&num(record.batteryQuantity)>0)throw Error('On-grid-only systems cannot include battery configurations.');
  const actual=Math.round((num(record.panelWattageWp)*num(record.panelQuantity)/1000+Number.EPSILON)*1000)/1000;
  if(record.actualSolarCapacityKw&&Math.abs(num(record.actualSolarCapacityKw)-actual)>0.001)throw Error('Actual solar capacity must equal panel wattage × panel quantity ÷ 1000.');
  record.actualSolarCapacityKw=actual;
 }
 if(collection==='bomTemplates'){
  if(!Array.isArray(record.items)||!record.items.length)throw Error('Add at least one inventory product.');
  const ids=new Set();
  for(const [index,item] of record.items.entries()){
   if(!item.id||!item.productId||ids.has(item.id))throw Error('Each BOM row needs a unique row ID and an inventory product.');
   ids.add(item.id);
   const product=db.inventory.find(candidate=>candidate.id===item.productId);
   if(!product||product.status==='Inactive')throw Error('BOM items must reference products that exist in Inventory.');
   item.displayOrder=index+1;
   item.quantityMode=item.quantityMode==='Formula'?'Formula':'Fixed';
   if(item.quantityMode==='Fixed'&&(!Number.isFinite(num(item.quantity))||num(item.quantity)<=0))throw Error('Fixed BOM quantities must be positive.');
   if(item.quantityMode==='Formula'&&!['Panel Quantity','Actual Solar Capacity','Inverter Quantity','Battery Quantity'].includes(item.formula))throw Error('Choose a supported formula for every formula-based BOM item.');
   if(item.mandatory!==false&&item.quantityMode==='Fixed')validateBomQuantity(item.quantity,product.unit||'unit');
  }
  if(record.status==='Active'&&(db.bomTemplates||[]).some(other=>other.id!==existingId&&other.status==='Active'&&String(other.name||'').trim().toLowerCase()===String(record.name||'').trim().toLowerCase()))throw Error('An active BOM template with this name already exists.');
 }
 if(collection==='customerPriceBooks'){
  if(!record.kitCategoryId||!record.systemConfigurationId||!record.systemType||!record.phase||!record.supplyScope)throw Error('Price books must specify a kit category, system configuration, system type, phase and supply scope.');
  if(record.pricingMethod==='Fixed Package Pricing'&&num(record.customerSellingPrice)<=0)throw Error('Enter a positive fixed customer selling price.');
  if(record.pricingMethod==='Per kWp Pricing'&&num(record.pricePerKw)<=0)throw Error('Enter a positive customer price per kWp.');
  if(record.pricingMethod==='Capacity Slab Pricing'){
   if(!Array.isArray(record.capacitySlabs)||!record.capacitySlabs.length)throw Error('Add at least one capacity price slab.');
   const slabs=record.capacitySlabs.slice().sort((a,b)=>num(a.minimumKw)-num(b.minimumKw));
   for(let index=0;index<slabs.length;index++)if(num(slabs[index].minimumKw)<=0||num(slabs[index].maximumKw)<num(slabs[index].minimumKw)||num(slabs[index].pricePerKw)<=0||index&&num(slabs[index].minimumKw)<=num(slabs[index-1].maximumKw))throw Error('Capacity slabs need positive, non-overlapping ranges and per-kWp rates.');
   record.capacitySlabs=slabs;
  }
  if(!record.gstProfileId)throw Error('Select a GST profile for this customer price.');
  if(record.effectiveTo&&record.effectiveFrom&&record.effectiveTo<record.effectiveFrom)throw Error('Price-book end date cannot be before its start date.');
  if(record.status==='Active'&&!db.gstProfiles.some(profile=>profile.id===record.gstProfileId&&profile.status==='Active'))throw Error('Activate the selected GST profile before activating this customer price.');
  if(configDuplicatePriceExists(record,existingId))throw Error('An active price with the same configuration and overlapping effective dates already exists.');
 }
 if(collection==='solarPackages'){
  const category=db.kitCategories.find(item=>item.id===record.kitCategoryId),system=db.systemConfigurations.find(item=>item.id===record.systemConfigurationId),structure=db.structureConfigurations.find(item=>item.id===record.structureConfigurationId),template=db.bomTemplates.find(item=>item.id===record.bomTemplateId),gstProfile=db.gstProfiles.find(item=>item.id===record.gstProfileId);
  if(!category||!system||!structure||!template||!gstProfile)throw Error('Select an existing kit category, system, structure, BOM and GST profile for this package.');
  if(system.systemType!==template.systemType||system.id!==template.systemConfigurationId||category.id!==template.kitCategoryId||structure.id!==template.structureConfigurationId||system.panelClassification!==template.panelClassification||system.phase!==template.phase||structure.supplyScope!==template.supplyScope)throw Error('The package category, system, structure and BOM must describe the same configuration.');
  record.pricingMethod=record.pricingMethod||SOLAR_PACKAGE_PRICING_METHODS[3];
  if(!SOLAR_PACKAGE_PRICING_METHODS.includes(record.pricingMethod))throw Error('Choose a supported package pricing method.');
  record.capacityBasis=record.capacityBasis||'nominal-ac';
  const calculatedPriceMethods=[SOLAR_PACKAGE_PRICING_METHODS[0],SOLAR_PACKAGE_PRICING_METHODS[1],SOLAR_PACKAGE_PRICING_METHODS[2],SOLAR_PACKAGE_PRICING_METHODS[4]];
  if(calculatedPriceMethods.includes(record.pricingMethod)){
   if(record.status==='Active')record.customerSellingPrice=calculateSolarPackageBomPrice(record,today(),record);
   else record.customerSellingPrice=0;
  }else if(!Number.isFinite(num(record.customerSellingPrice))||num(record.customerSellingPrice)<=0)throw Error('Enter a customer selling price greater than zero.');
  if(record.allowBelowCost===true&&!String(record.belowCostReason||'').trim())throw Error('An approved below-cost price needs a reason.');
  if(!['Inclusive','Exclusive'].includes(record.gstInclusion))throw Error('Choose whether the customer selling price includes GST.');
  if(record.status==='Active'&&[category,system,structure,template,gstProfile].some(item=>item.status!=='Active'))throw Error('Activate all linked package components and GST profile before activating this package.');
  if(record.effectiveTo&&record.effectiveFrom&&record.effectiveTo<record.effectiveFrom)throw Error('Package end date cannot be before its start date.');
  const overlaps=(db.solarPackages||[]).some(other=>other.id!==existingId&&other.status==='Active'&&record.status==='Active'
   &&other.kitCategoryId===record.kitCategoryId&&other.systemConfigurationId===record.systemConfigurationId&&other.structureConfigurationId===record.structureConfigurationId
   &&(other.effectiveTo||'9999-12-31')>=(record.effectiveFrom||'')&&(record.effectiveTo||'9999-12-31')>=(other.effectiveFrom||''));
  if(overlaps)throw Error('An active package with the same kit, capacity and structure already exists for overlapping dates. Duplicate or update that package instead.');
  record.systemType=system.systemType;record.nominalCapacityKw=num(system.nominalCapacityKw);record.actualSolarCapacityKw=num(system.actualSolarCapacityKw);
  record.panelClassification=system.panelClassification;record.phase=system.phase;record.batteryConfiguration=batteryConfigurationForSystem(system);
  record.structureName=structure.name;record.supplyScope=structure.supplyScope;
  if(record.status==='Active'&&!db.gstProfiles.some(profile=>profile.id===record.gstProfileId&&profile.status==='Active'))throw Error('Activate the selected GST profile before activating this package.');
 }
 if(collection==='gstProfiles'){
  effectiveGstRate(record);
  if(record.effectiveTo&&record.effectiveFrom&&record.effectiveTo<record.effectiveFrom)throw Error('GST profile end date cannot be before its start date.');
 }
 if(collection==='subsidyConfigurations'){
  if(record.maximumCapacityKw&&num(record.maximumCapacityKw)<num(record.minimumCapacityKw))throw Error('Maximum subsidy capacity cannot be less than the minimum capacity.');
  if(num(record.maximumSubsidy)<0||num(record.subsidyAmount)<0)throw Error('Subsidy values cannot be negative.');
 }
 if(collection==='paymentTemplates')validateMilestones(record.milestones);
 if(collection==='optionalUpgrades'){
  if(num(record.customerUnitPrice)<0||num(record.quantity)<=0)throw Error('Optional upgrades need a non-negative unit price and positive quantity.');
  if(!Number.isFinite(num(record.gstRate))||num(record.gstRate)<0||num(record.gstRate)>100)throw Error('Enter a valid GST rate from 0% to 100% for the upgrade.');
  if(!Array.isArray(record.compatibleConfigurations))throw Error('Compatible system configurations must be a JSON array.');
 }
 return record;
}
function openQuotationConfigRecord(collection,existing,clone=false){
 const module=QUOTATION_CONFIG_MODULES.find(item=>item.collection===collection);
 if(!module||!canManageQuotationConfig(collection)){toast('You do not have permission to change this quotation configuration.',true);return}
 const source=clone?{...existing,name:`${existing?.name||'Configuration'} copy`,status:'Draft'}:existing||{};
 const formFields=module.fields;
 const fields=formFields.map(field=>{
  const [name,,type]=field;
  if(collection==='materialMaster'&&type==='priceSlabs')return materialPriceSlabsEditor(source);
  if(collection==='bomTemplates'&&name==='items')return bomTemplateItemsEditor(source.items);
  return quotationConfigInput(source,field)
 }).join('')+(collection==='materialMaster'?'<div class="full info-note" data-generator-pricing-help>The new Quotation Generator uses only this price per panel / material unit. It does not use legacy rates, price slabs, customer price books, or solar package prices.</div><div class="full info-note" data-material-pricing-help></div>':'')+(collection==='bomTemplates'?'<div class="full info-note">Products, units, and rates are linked directly to Inventory. Update the inventory product to change its quotation rate.</div>':'')+(collection==='solarPackages'?'<div class="full info-note" data-auto-package-price-hint>Manual pricing keeps the entered fixed selling price.</div>':'');
 openModal(`${clone?'Clone':existing?'Update':'Create'} ${module.title}`,`Changes are saved to this company and included in quotation audit history.`,fields,async values=>{
  const record={...(clone?{}:source)};
  for(const [name,,type] of formFields){
   if(type==='json'||type==='priceSlabs'){
    try{record[name]=JSON.parse(values[name]||'[]')}catch{throw Error(`${name} must contain valid JSON.`)}
   }else if(type==='boolean')record[name]=values[name]==='true';
   else if(type==='number')record[name]=values[name]===''?'':num(values[name]);
   else record[name]=String(values[name]??'').trim();
  }
  if(collection==='materialMaster'){
   record.productCategory=['Solar PV Module','On-grid Inverter','Hybrid Inverter'].includes(record.materialCategory)
    ?(['Budget','Standard','Premium'].includes(record.productCategory)?record.productCategory:'Standard')
    :'Standard';
  }
  if(formFields.some(([name,,type,required])=>required&&type!=='json'&&!String(record[name]??'').trim()))throw Error('Complete all required configuration fields.');
  if(collection==='customerPriceBooks'&&existing?.status==='Active'){
   const lockedFields=['name','kitCategoryId','systemConfigurationId','systemType','panelClassification','phase','batteryConfiguration','structureConfigurationId','supplyScope','pricingMethod','customerSellingPrice','pricePerKw','capacitySlabs','gstProfileId','gstInclusion','effectiveFrom'];
   if(lockedFields.some(field=>JSON.stringify(record[field]??'')!==JSON.stringify(existing[field]??'')))throw Error('Active customer prices are immutable. Clone the entry to create a new effective-dated price; only status and end date may be updated.');
  }
  if(collection==='solarPackages'&&!clone&&existing&&existing.status!=='Draft'){
   const lockedFields=['kitCategoryId','systemConfigurationId','structureConfigurationId','bomTemplateId','pricingMethod','markupPercent','marginPercent','ratePerKw','capacityBasis','allowBelowCost','belowCostReason','customerSellingPrice','gstProfileId','gstInclusion','effectiveFrom'];
   if(lockedFields.some(field=>JSON.stringify(record[field]??'')!==JSON.stringify(field==='pricingMethod'?(existing[field]||SOLAR_PACKAGE_PRICING_METHODS[3]):existing[field]??'')))throw Error('Package pricing and configuration are immutable after activation. Duplicate the package to create a new effective-dated version; only status and end date may be updated.');
  }
  validateQuotationConfiguration(collection,record,clone?'':existing?.id);
  record.shared=true;record.assignedTo=uid();record.updatedAt=stamp();record.updatedBy=uid();
  if(!existing||clone){record.createdAt=stamp();record.createdBy=uid()}
  await writeRecord(collection,record,clone?'':existing?.id);
 },existing&&!clone?{recordType:'quotationConfig',recordId:existing.id}:null)
 const root=$('#modal-root');
 if(collection==='materialMaster'){bindMaterialPriceSlabEditor(root,Array.isArray(source.customerPriceSlabs)?source.customerPriceSlabs:[]);bindMaterialPricingFields(root)}
 if(collection==='bomTemplates')bindBomTemplateItemsEditor(root,Array.isArray(source.items)?source.items:[]);
 if(collection==='solarPackages'){
  const method=root.querySelector('[name="pricingMethod"]'),price=root.querySelector('[name="customerSellingPrice"]'),hint=root.querySelector('[data-auto-package-price-hint]'),categoryPick=root.querySelector('[name="kitCategoryId"]'),systemPick=root.querySelector('[name="systemConfigurationId"]'),structurePick=root.querySelector('[name="structureConfigurationId"]'),bomPick=root.querySelector('[name="bomTemplateId"]');
  const recalculate=()=>{
   const inputs={markupPercent:root.querySelector('[name="markupPercent"]'),marginPercent:root.querySelector('[name="marginPercent"]'),ratePerKw:root.querySelector('[name="ratePerKw"]'),capacityBasis:root.querySelector('[name="capacityBasis"]'),allowBelowCost:root.querySelector('[name="allowBelowCost"]'),belowCostReason:root.querySelector('[name="belowCostReason"]')};
   const dynamicFields={markupPercent:method.value===SOLAR_PACKAGE_PRICING_METHODS[1],marginPercent:method.value===SOLAR_PACKAGE_PRICING_METHODS[2],ratePerKw:method.value===SOLAR_PACKAGE_PRICING_METHODS[4],capacityBasis:method.value===SOLAR_PACKAGE_PRICING_METHODS[4]};
   for(const [name,visible] of Object.entries(dynamicFields)){const control=inputs[name];if(control)control.closest('label').classList.toggle('hidden',!visible)}
   const calculated=method.value!==SOLAR_PACKAGE_PRICING_METHODS[3];price.readOnly=calculated;
   if(!calculated){hint.textContent='Manual fixed pricing uses the entered package price.';return}
   try{
    const total=calculateSolarPackageBomPrice({
     systemConfigurationId:root.querySelector('[name="systemConfigurationId"]').value,
     structureConfigurationId:root.querySelector('[name="structureConfigurationId"]').value,
     bomTemplateId:root.querySelector('[name="bomTemplateId"]').value,
     pricingMethod:method.value,
     markupPercent:inputs.markupPercent?.value,
     marginPercent:inputs.marginPercent?.value,
     ratePerKw:inputs.ratePerKw?.value,
     capacityBasis:inputs.capacityBasis?.value,
     customerSellingPrice:price.value,
     allowBelowCost:inputs.allowBelowCost?.value==='true',
     belowCostReason:inputs.belowCostReason?.value
    },today(),{
     pricingMethod:method.value,
     markupPercent:inputs.markupPercent?.value,
     marginPercent:inputs.marginPercent?.value,
     ratePerKw:inputs.ratePerKw?.value,
     capacityBasis:inputs.capacityBasis?.value,
     customerSellingPrice:price.value,
     allowBelowCost:inputs.allowBelowCost?.value==='true',
     belowCostReason:inputs.belowCostReason?.value
    });
    price.value=String(total);hint.textContent=`Calculated package price: ${money(total)}.`
   }catch(error){price.value='';hint.textContent=error.message||'Complete the BOM and material selling rates to calculate this package.'}
  };
  const refreshBomOptions=()=>{
   const system=db.systemConfigurations.find(item=>item.id===systemPick.value),structure=db.structureConfigurations.find(item=>item.id===structurePick.value),previousBom=bomPick.value;
   const matches=system&&structure?matchingBomTemplates({kitCategoryId:categoryPick.value,systemConfigurationId:system.id,systemType:system.systemType,panelClassification:system.panelClassification,phase:system.phase,batteryConfiguration:batteryConfigurationForSystem(system),structureConfigurationId:structure.id,supplyScope:structure.supplyScope}):[];
   bomPick.innerHTML=`<option value="">${matches.length?'Select matching active BOM':'No active BOM matches this package'}</option>${matches.map(item=>`<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}`;
   bomPick.value=matches.some(item=>item.id===previousBom)?previousBom:matches[0]?.id||'';recalculate()
  };
  method.addEventListener('change',recalculate);
  [...Object.values({markup:root.querySelector('[name="markupPercent"]'),margin:root.querySelector('[name="marginPercent"]'),rate:root.querySelector('[name="ratePerKw"]'),basis:root.querySelector('[name="capacityBasis"]'),belowCost:root.querySelector('[name="allowBelowCost"]'),reason:root.querySelector('[name="belowCostReason"]')})].filter(Boolean).forEach(control=>{control.addEventListener('input',recalculate);control.addEventListener('change',recalculate)});
  [categoryPick,systemPick,structurePick].forEach(control=>control.addEventListener('change',refreshBomOptions));
  refreshBomOptions()
 }
 if(collection==='systemConfigurations'){
  const wattage=root.querySelector('[name="panelWattageWp"]'),quantity=root.querySelector('[name="panelQuantity"]'),actual=root.querySelector('[name="actualSolarCapacityKw"]');
  const updateActualCapacity=()=>{actual.value=num(wattage.value)>0&&num(quantity.value)>0?(num(wattage.value)*num(quantity.value)/1000).toFixed(3):''};
  wattage.addEventListener('input',updateActualCapacity);quantity.addEventListener('input',updateActualCapacity);updateActualCapacity();
 }
}
function renderQuotes(){
 if(isDemo&&(db.quotations||[]).some(quote=>['Approved','Sent','Under Negotiation'].includes(normalizeQuotationStatus(quote.status))&&quote.validUntil&&quote.validUntil<today()))setTimeout(()=>expireOpenQuotations().then(render).catch(error=>toast(error.message||'Unable to expire quotations.',true)),0);
 const rows=matching(visible(db.quotations),q=>[leadOf(q.leadId)?.customerName,q.systemType,normalizeQuotationStatus(q.status),q.productName,personOf(q.assignedTo),quotationReference(q)].join(' ')),total=rows.reduce((sum,quote)=>sum+num(quote.price),0);
 const quotationRows=rows.map(quote=>{
  const reference=quotationReference(quote),status=normalizeQuotationStatus(quote.status),next=quotationTransitions(status).filter(nextStatus=>nextStatus!=='Revised'&&nextStatus!=='Converted to Project'&&(!['Approved','Draft'].includes(nextStatus)||elevated())&&(status!=='Pending Approval'||elevated()));
  return `<tr><td><strong>${esc(reference)}</strong><small>Valid until ${dateLabel(quote.validUntil)}</small>${quote.revisionOf?`<small>Version ${num(quote.version)||1} · revises ${esc(quote.revisionOf)}</small>`:''}</td><td><strong>${esc(leadOf(quote.leadId)?.customerName||'—')}</strong></td><td>${esc(quote.systemType)}<small>${esc(quote.productName||'Manual pricing')}</small></td><td>${fmtKw(quote.capacityKw)}</td><td><strong>${money(quote.price)}</strong><small>GST ${num(quote.gstRate)}% · ${money(quote.gstAmount)}</small></td><td><strong>${money(quote.customerPayable??quote.price)}</strong><small>Subsidy estimate ${money(num(quote.centralSubsidy)+num(quote.stateSubsidy))}</small></td><td>${tag(status)}</td><td>${status!=='Pending Approval'?`<button class="cell-action" data-print-quote="${esc(quote.id)}">View / Print</button>`:''}${status==='Draft'?`<button class="cell-action" data-act="edit-quotation" data-id="${esc(quote.id)}">Edit</button>`:''}${next.length?`<button class="cell-action" data-quotation-status="${esc(quote.id)}">Update status</button>`:''}${status==='Revision Requested'?`<button class="cell-action" data-quotation-revision="${esc(quote.id)}">Create revision</button>`:''}</td></tr>`
 }).join('');
 return `${renderQuotationBranding()}<div class="stat-grid">${displayCard('Quotes created',String(rows.length),'All proposals','▤','blue')}${displayCard('Total quoted',money(total),'GST included where configured','₹','green')}${displayCard('Accepted',String(rows.filter(quote=>['Accepted','Converted to Project'].includes(normalizeQuotationStatus(quote.status))).length),'Customer-approved proposals','✓','violet')}${displayCard('Awaiting reply',String(rows.filter(quote=>['Sent','Under Negotiation','Revision Requested'].includes(normalizeQuotationStatus(quote.status))).length),'Sent or awaiting customer response','◷','orange')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Quotation register</div><div class="panel-subtitle">Move quotations through approved lifecycle steps. Acceptance records the lead win and booking advance separately.</div></div>${filterBar('Search customer, quotation ID or system...',QUOTESTATUS)}</div>${table(['Quotation ID','Customer','System','Capacity','Gross incl. GST','Customer after subsidy / payment','Status','Action'],quotationRows)}<p class="privacy">Subsidy is an estimate only. Confirm current central/state eligibility and tax treatment before issuing a customer offer.</p></div>`
}
async function expireOpenQuotations(){
 const expirable=new Set(['Approved','Sent','Under Negotiation','Revision Requested']);
 for(const quote of db.quotations||[]){
  const status=normalizeQuotationStatus(quote.status);
  if(expirable.has(status)&&quote.validUntil&&quote.validUntil<today())await writeRecord('quotations',{status:'Expired',statusChangedAt:stamp(),statusChangedBy:uid(),statusReason:'Quotation validity ended.',updatedAt:stamp()},quote.id)
 }
}
function openQuotationStatus(quote){
 const current=normalizeQuotationStatus(quote.status),next=quotationTransitions(current).filter(status=>status!=='Revised'&&(!['Approved','Draft'].includes(status)||elevated()));
 if(current==='Pending Approval'&&!elevated()){toast('Only a manager can review a quotation override.',true);return}
 if(!next.length){toast('This quotation has no available status transitions.',true);return}
 const fields=`<div class="full"><strong>${esc(quotationReference(quote))}</strong> · ${esc(current)}</div>${select('status','Next status',next,next[0])}${textarea('reason','Transition note (required for rejection or cancellation)',quote.statusReason||'')}`;
 openModal('Update quotation status','Select a permitted next step. Status changes are retained in the audit history.',fields,values=>transitionQuotation(quote,values.status,values.reason),{recordType:'quotation',recordId:quote.id,leadId:quote.leadId,assignedTo:quote.assignedTo},'Update status →')
}
async function ensureSalesOrderForAcceptedQuotation(quote){
 let order=(db.salesOrders||[]).find(item=>item.quotationId===quote.id);
 if(order)return order;
 const lead=leadOf(quote.leadId);if(!lead)throw Error('The quotation customer could not be found.');
 const orderId=`SO-${Date.now().toString(36)}${Math.floor(Math.random()*999)}`;
 order={id:orderId,leadId:quote.leadId,quotationId:quote.id,assignedTo:quote.assignedTo||lead.assignedTo,status:'Advance Pending',contractBasis:quote.contractBasis||'GST inclusive',initialDepositPercent:num(quote.initialDepositPercent??20),contractValue:num(quote.customerPayable??quote.price),confirmedAt:stamp(),confirmedBy:uid(),createdAt:stamp(),createdBy:uid(),tenantId:tenantId()};
 const id=await writeRecord('salesOrders',order);
 return db.salesOrders.find(item=>item.id===id)||{...order,id}
}
async function ensureBookingAdvancePayment(quote,order){
 if(!planHasFeature('payments'))return;
 const existing=(db.payments||[]).find(payment=>payment.salesOrderId===order.id&&String(payment.kind||'').toLowerCase()==='booking advance');
 if(existing)return existing.id;
 const amount=requiredBookingAdvance(order.contractValue,order.initialDepositPercent);
 if(amount<=0)return null;
 const payment={leadId:quote.leadId,quotationId:quote.id,salesOrderId:order.id,assignedTo:quote.assignedTo||leadOf(quote.leadId)?.assignedTo||uid(),kind:'Booking Advance',expectedAmount:amount,amount:0,totalAmount:0,amountReceivedRecorded:false,gstRate:0,gstAmount:0,paymentMode:'Bank transfer',paymentDate:today(),referenceNo:'',supportingDocument:'',idempotencyKey:'',status:'Promised',createdAt:stamp(),createdBy:uid(),updatedAt:stamp()};
 return writeRecord('payments',payment)
}
async function reconcileAcceptedQuotations(){
 for(const quote of db.quotations||[]){
  if(normalizeQuotationStatus(quote.status)!=='Accepted')continue;
  const order=await ensureSalesOrderForAcceptedQuotation(quote);
  await ensureBookingAdvancePayment(quote,order);
  await ensureProjectForAcceptedQuotation(quote,order)
 }
}
async function transitionQuotation(quote,target,reason=''){
 const current=normalizeQuotationStatus(quote.status),next=normalizeQuotationStatus(target),note=String(reason||'').trim();
 if(!canTransitionQuotation(current,next))throw Error(`Quotation cannot move from ${current} to ${next}.`);
 if(['Approved','Draft'].includes(next)&&!elevated())throw Error('Only a manager can approve or return a quotation for changes.');
 if(current==='Pending Approval'&&!elevated())throw Error('Only a manager can review a quotation override.');
 if(next==='Pending Approval'&&!quote.configurationSnapshot?.priceOverride)throw Error('Pending approval is reserved for quotations with a restricted price override.');
 if(next==='Approved'&&current==='Pending Approval'&&!quote.configurationSnapshot?.priceOverride)throw Error('No restricted price override is awaiting approval.');
 if(['Rejected','Cancelled'].includes(next)&&!note)throw Error('Enter a reason for rejecting or cancelling the quotation.');
 if(next==='Expired'&&(!quote.validUntil||quote.validUntil>=today()))throw Error('A quotation can be expired only after its validity date has passed.');
 if(next==='Accepted'&&terminalLeadStage(leadOf(quote.leadId)?.stage))throw Error('Terminal leads cannot accept a quotation.');
 if(next==='Converted to Project')throw Error('A quotation is converted only after its required booking advance is verified.');
 const data={status:next,statusChangedAt:stamp(),statusChangedBy:uid(),statusReason:note,updatedAt:stamp()};
 if(next==='Approved'&&quote.configurationSnapshot?.priceOverride){
  const snapshot={...quote.configurationSnapshot,priceOverride:{...quote.configurationSnapshot.priceOverride,approvalStatus:'Approved',authorizedBy:uid(),authorizedAt:stamp()}};
  data.configurationSnapshot=snapshot
 }
 await writeRecord('quotations',data,quote.id);
 if(next==='Accepted'){
  const accepted=db.quotations.find(item=>item.id===quote.id),lead=leadOf(quote.leadId),order=await ensureSalesOrderForAcceptedQuotation(accepted);
  await ensureBookingAdvancePayment(accepted,order);
  if(lead.stage!=='Won')await writeRecord('leads',{stage:'Won',orderId:order.id,updatedAt:stamp()},lead.id);
  else if(lead.orderId!==order.id)await writeRecord('leads',{orderId:order.id,updatedAt:stamp()},lead.id);
  await ensureProjectForAcceptedQuotation(accepted,order)
 }else if(next==='Revised'){
  await createHistory({recordType:'quotation',recordId:quote.id,leadId:quote.leadId,assignedTo:quote.assignedTo,event:'Quotation version superseded',comment:note})
 }else await syncLeadStatus(quote.leadId)
}
function openQuotationGenerator(existing=null,revision=false){
 if(!featurePageAllowed('quotationPreview')){toast('Quotation features are no longer available.',true);return}
 if(existing&&!revision&&normalizeQuotationStatus(existing.status)!=='Draft'){toast('Only draft quotations can be edited. Request a revision to create a new version.',true);return}
 if(revision&&normalizeQuotationStatus(existing?.status)!=='Revision Requested'){toast('Request a revision before creating a new quotation version.',true);return}
 const snapshot=existing?.configurationSnapshot||{};
 const savedSystem=activeQuotationConfigurations('systemConfigurations').find(item=>item.id===(existing?.systemConfigurationId||snapshot.system?.id));
 quotationPreviewState=existing?{
  leadId:existing.leadId||'',customerName:existing.customerDetailsSnapshot?.customerName||leadOf(existing.leadId)?.customerName||'',customerPhone:existing.customerDetailsSnapshot?.phone||leadOf(existing.leadId)?.phone||'',systemType:existing.systemType||snapshot.system?.systemType||'',
  systemConfigurationId:existing.systemConfigurationId||snapshot.system?.id||'',capacityChoiceId:quotationCapacityChoiceId(savedSystem?.nominalCapacityKw||snapshot.system?.nominalCapacityKw,savedSystem?.phase||snapshot.system?.phase||existing.phase),capacityKw:savedSystem?.nominalCapacityKw||snapshot.system?.nominalCapacityKw||0,phase:savedSystem?.phase||snapshot.system?.phase||existing.phase||'',panelClassification:existing.panelClassification||snapshot.system?.panelClassification||'NDCR',
  bomTemplateId:existing.bomTemplateId||snapshot.bomTemplate?.id||'',
  structureConfigurationId:existing.structureConfigurationId||snapshot.structure?.id||'',
  gstProfileId:snapshot.gstProfile?.id||'',paymentTemplateId:existing.paymentTemplateId||snapshot.paymentTemplate?.id||'',
  quantities:snapshot.bomQuantities||{},materialIds:snapshot.materialIdsByBomItem||{},chargeAmounts:snapshot.chargeAmounts||{},
  omittedRowIds:snapshot.omittedBomItemIds||[],optionalTouchedIds:snapshot.optionalTouchedBomItemIds||[],northHeight:snapshot.structure?.northHeight,
  southHeight:snapshot.structure?.southHeight,customSpecs:snapshot.customStructureSpecifications||'',
  override:Boolean(snapshot.priceOverride),revisedPrice:snapshot.priceOverride?.amount||'',
  overrideReason:snapshot.priceOverride?.reason||'',existingId:revision?'':existing.id,
  revisionOf:revision?existing.id:'',version:revision?num(existing.version||1)+1:num(existing.version||1),
  sourceRecord:existing,dirty:false,calculation:null,error:''
 }:null;
 goPage('quotationPreview')
}
function previewUnitKey(value){
 const unit=String(value||'').trim().toLowerCase().replace(/[.\s]/g,'');
 if(['m','meter','meters','metre','metres','mtr'].includes(unit))return 'm';
 if(['no','nos','number','numbers','pc','pcs','piece','pieces','unit','units'].includes(unit))return 'count';
 return unit
}
function inventoryProductMaterialCategory(product){
 const label=`${product.category||''} ${product.name||''}`.toLowerCase();
 if(/solar panel|pv module|photovoltaic/.test(label))return 'Solar PV Module';
 if(/inverter/.test(label))return /hybrid/.test(label)?'Hybrid Inverter':'On-grid Inverter';
 if(/battery/.test(label))return 'Lithium Battery';
 if(/ac\s*cable/.test(label))return 'AC Cable';
 if(/dc\s*cable/.test(label))return 'DC Cable';
 if(/earth(?:ing)?\s*cable/.test(label))return 'Earthing Cable';
 if(/acdb|ac distribution box/.test(label))return 'AC Distribution Box';
 if(/dcdb|dc combiner|dc distribution box/.test(label))return 'DC Combiner Box';
 if(/earth bit|earthing bit/.test(label))return 'Earthing Bit';
 if(/earthing kit|earth electrode/.test(label))return 'Earthing Kit';
 if(/lightning arrester/.test(label))return 'Lightning Arrester';
 if(/mounting structure|structure/.test(label))return 'Module Mounting Structure';
 if(/installation|commissioning/.test(label))return 'Installation and Commissioning';
 if(/accessor/.test(label))return 'Other Accessories';
 if(/monitor/.test(label))return 'Monitoring Device';
 return product.category||'Other Accessories'
}
function quotationInventoryMaterials(){
 return (db.inventory||[]).filter(product=>product.id&&product.name&&product.status!=='Inactive').map(product=>({
  ...product,
  id:product.id,
  productId:product.id,
  inventoryProduct:true,
  materialCategory:inventoryProductMaterialCategory(product),
  description:product.name,
  make:product.brand||'',
  capacity:num(product.panelCapacityWp)>0?`${num(product.panelCapacityWp)} Wp`:'',
  capacityKwp:num(product.panelCapacityWp)>0?num(product.panelCapacityWp)/1000:0,
  capacityKwh:0,
  uom:product.unit||'unit',
  quotationUnitPrice:num(product.unitRate),
  customerUnitPrice:num(product.unitRate),
  customerPriceSlabs:[],
  pricingBasis:'unit',
  purchaseCost:num(product.purchaseCost),
  phase:product.phase||'',
  status:product.status||'Active',
  displayInQuotation:true
 }))
}
function structureInventoryProduct(configurationId){
 const productIds={'STRUCTURE-STANDARD':'SKU-3KW-STRUCTURE-STANDARD','STRUCTURE-HIGH-RAISED':'SKU-3KW-STRUCTURE-HIGH-RAISED','STRUCTURE-MINI-RAIL':'SKU-3KW-STRUCTURE-MINI-RAIL'};
 const productId=productIds[configurationId];
 return productId?db.inventory.find(item=>item.id===productId)||null:null
}
function supportedQuotationCapacity(system){
 const capacity=Math.round(num(system.nominalCapacityKw));
 return capacity>=2&&capacity<=100&&(capacity<=5||system.phase==='Three Phase')
}
function quotationCapacityChoiceId(capacity,phase){
 return `capacity-${Math.round(num(capacity))}-${String(phase||'').toLowerCase().replace(/\s+/g,'-')}`
}
function quotationCapacityOptions(systemType){
 const options=[];
 for(let capacity=2;capacity<=100;capacity++){
  for(const phase of capacity<=5?['Single Phase','Three Phase']:['Three Phase']){
   options.push({id:quotationCapacityChoiceId(capacity,phase),nominalCapacityKw:capacity,systemType,phase})
  }
 }
 return options
}
function configuredSystemForCapacity(systems,systemType,capacity,phase,panelClassification){
 const matches=systems.filter(item=>item.systemType===systemType&&Math.round(num(item.nominalCapacityKw))===num(capacity)&&item.phase===phase&&supportedQuotationCapacity(item));
 return matches.find(item=>item.panelClassification===panelClassification)||matches[0]||null
}
function quotationPreviewContext(){
 const leads=choiceLeads(),systems=activeQuotationConfigurations('systemConfigurations').filter(supportedQuotationCapacity),structures=activeQuotationConfigurations('structureConfigurations'),materials=quotationInventoryMaterials(),templates=activeQuotationConfigurations('bomTemplates'),gstProfiles=activeQuotationConfigurations('gstProfiles'),paymentTemplates=activeQuotationConfigurations('paymentTemplates');
 if(!quotationPreviewState){
  const firstSystem=systems[0],firstTemplate=templates[0],structureConfigurationId=structures.find(item=>item.id==='STRUCTURE-STANDARD')?.id||structures[0]?.id||'',matchingLead=leads.find(item=>num(leadOf(item.id)?.capacityKw)===num(firstSystem?.nominalCapacityKw));
  const initialLead=matchingLead||leadOf(leads[0]?.id);
  quotationPreviewState={leadId:matchingLead?.id||leads[0]?.id||'',customerName:initialLead?.customerName||'',customerPhone:initialLead?.phone||'',systemType:firstSystem?.systemType||'',systemConfigurationId:firstSystem?.id||'',capacityChoiceId:quotationCapacityChoiceId(firstSystem?.nominalCapacityKw,firstSystem?.phase),capacityKw:num(firstSystem?.nominalCapacityKw),phase:firstSystem?.phase||'',panelClassification:firstSystem?.panelClassification||'NDCR',bomTemplateId:firstTemplate?.id||'',structureConfigurationId,gstProfileId:gstProfiles[0]?.id||'',paymentTemplateId:paymentTemplates[0]?.id||'',quantities:{},materialIds:{},chargeAmounts:{installation:0,otherAccessories:0,civilWork:0,transportation:0},omittedRowIds:[],optionalTouchedIds:[],northHeight:'',southHeight:'',customSpecs:'',override:false,revisedPrice:'',overrideReason:'',existingId:'',revisionOf:'',version:1,sourceRecord:null,dirty:false,calculation:null,error:''};
 }
 const state=quotationPreviewState;
 if(!leads.some(item=>item.id===state.leadId))state.leadId=leads[0]?.id||'';
 if(!templates.some(item=>item.id===state.bomTemplateId))state.bomTemplateId=templates[0]?.id||'';
 if(!structures.some(item=>item.id===state.structureConfigurationId))state.structureConfigurationId=structures[0]?.id||'';
 let system=systems.find(item=>item.id===state.systemConfigurationId&&item.systemType===state.systemType);
 if(system){
  state.capacityChoiceId=quotationCapacityChoiceId(system.nominalCapacityKw,system.phase);
  state.capacityKw=num(system.nominalCapacityKw);state.phase=system.phase||'';state.panelClassification=system.panelClassification||state.panelClassification||'NDCR'
 }else{
  const capacityOptions=quotationCapacityOptions(state.systemType),capacityChoice=capacityOptions.find(item=>item.id===state.capacityChoiceId)||capacityOptions.find(item=>item.nominalCapacityKw===num(state.capacityKw)&&item.phase===state.phase)||capacityOptions[0];
  if(capacityChoice){
   state.capacityChoiceId=capacityChoice.id;state.capacityKw=capacityChoice.nominalCapacityKw;state.phase=capacityChoice.phase;
   system=configuredSystemForCapacity(systems,state.systemType,capacityChoice.nominalCapacityKw,capacityChoice.phase,state.panelClassification);
   if(system){state.systemConfigurationId=system.id;state.panelClassification=system.panelClassification||state.panelClassification}
   else{
    state.systemConfigurationId='';
    system={id:`${capacityChoice.id}-${state.panelClassification||'NDCR'}`,systemType:state.systemType,nominalCapacityKw:capacityChoice.nominalCapacityKw,phase:capacityChoice.phase,panelClassification:state.panelClassification||'NDCR',actualSolarCapacityKw:0,inverterCapacityKw:capacityChoice.nominalCapacityKw}
   }
  }else{
   system=systems[0]||null;state.systemType=system?.systemType||'';state.systemConfigurationId=system?.id||'';
   state.capacityChoiceId=quotationCapacityChoiceId(system?.nominalCapacityKw,system?.phase);state.capacityKw=num(system?.nominalCapacityKw);state.phase=system?.phase||'';state.panelClassification=system?.panelClassification||'NDCR'
  }
 }
 if(!gstProfiles.some(item=>item.id===state.gstProfileId))state.gstProfileId=gstProfiles[0]?.id||'';
 if(!paymentTemplates.some(item=>item.id===state.paymentTemplateId))state.paymentTemplateId=paymentTemplates[0]?.id||'';
 const leadChoice=leads.find(item=>item.id===state.leadId),lead=leadOf(leadChoice?.id),template=templates.find(item=>item.id===state.bomTemplateId),structureRecord=structures.find(item=>item.id===state.structureConfigurationId),structureProduct=structureInventoryProduct(structureRecord?.id),gstProfile=gstProfiles.find(item=>item.id===state.gstProfileId),paymentTemplate=paymentTemplates.find(item=>item.id===state.paymentTemplateId);
 if(!Object.prototype.hasOwnProperty.call(state,'customerName'))state.customerName=lead?.customerName||'';
 if(!Object.prototype.hasOwnProperty.call(state,'customerPhone'))state.customerPhone=lead?.phone||'';
 const structure=structureRecord?{...structureRecord,northHeight:state.northHeight===''?structureRecord.northHeight:state.northHeight,southHeight:state.southHeight===''?structureRecord.southHeight:state.southHeight}:null;
 const selection=system&&structure?{systemConfigurationId:system.id,systemType:system.systemType,nominalCapacityKw:num(system.nominalCapacityKw),panelClassification:system.panelClassification,phase:system.phase,batteryConfiguration:batteryConfigurationForSystem(system),structureConfigurationId:structure.id,supplyScope:structure.supplyScope,actualSolarCapacityKw:num(system.actualSolarCapacityKw)}:null;
 const errors=[];
 if(!leadChoice||!lead)errors.push('Select a customer lead.');
 if(!selection)errors.push('An active system and mounting structure are required.');
 if(!template)errors.push('Select an active BOM template configured with Inventory products.');
 if(!gstProfile)errors.push('An active GST profile is required.');
 if(!paymentTemplate)errors.push('An active payment milestone template is required.');
 if(template&&(!Array.isArray(template.items)||!template.items.length))errors.push('The selected active BOM template has no inventory products.');
 let rows=[],quantityError='';
 if(template&&selection){
  try{
   rows=buildInventoryBom(template,system,materials,state.quantities).map(item=>{
    const material=item.product,included=item.included||material.included===true,omitted=state.omittedRowIds.includes(item.id);
    let unitPrice=0;
    try{unitPrice=resolveMaterialQuotationUnitPrice(material,included)}
    catch(error){if(!omitted)errors.push(error.message||`Enter a unit selling price for ${material.description}.`)}
    return {source:item.source,sourceRowId:item.id,material,quantity:item.quantity,uom:item.uom,mandatory:item.source.mandatory!==false,omitted,included,category:material.materialCategory,unitPrice,amount:num(item.quantity)*unitPrice,bomItem:{materialId:item.productId,productId:item.productId,description:material.description,make:material.make||'',quantity:item.quantity,uom:item.uom,customerUnitPrice:unitPrice,quotationUnitPrice:unitPrice,included}}
   })
  }catch(error){quantityError=error.message||'Unable to load the selected inventory BOM.'}
 }
 const chargeDefinitions=[
  {label:'Mounting structure',matches:categoryName=>categoryName==='Module Mounting Structure'},
  {label:'Installation',matches:categoryName=>categoryName==='Installation and Commissioning'},
  {label:'Other accessories',matches:categoryName=>categoryName==='Other Accessories'},
  {label:'Civil work',matches:categoryName=>/civil/i.test(categoryName)},
  {label:'Transportation',matches:categoryName=>/transport/i.test(categoryName)}
 ];
 const charges=chargeDefinitions.map(group=>({label:group.label,rows:rows.filter(row=>group.matches(String(row.category||'')))}));
 const panelRows=rows.filter(row=>row.category==='Solar PV Module'&&!row.omitted),dcCapacity=panelRows.length?panelRows.reduce((sum,row)=>sum+num(row.quantity)*num(row.material.capacityKwp),0):num(system?.actualSolarCapacityKw);
 const rate=(()=>{if(!gstProfile)return 0;try{return effectiveGstRate(gstProfile)}catch(error){errors.push(error.message||'The selected GST profile is invalid.');return 0}})();
 const requiresStructureHeights=rows.some(row=>row.category==='Module Mounting Structure'&&(num(row.material.northHeight)>0||num(row.material.southHeight)>0));
 return {leads,systems,structures,materials,gstProfiles,paymentTemplates,lead,system,structureRecord,structureProduct,structure,gstProfile,paymentTemplate,selection,templates,template,rows,charges,errors,quantityError,requiresStructureHeights,dcCapacity,acCapacity:num(system?.inverterCapacityKw),gstRate:rate}
}
function quotationPreviewPrice(context){
 if(context.errors.length)throw Error(context.errors[0]);
 if(context.quantityError)throw Error(context.quantityError);
 if(context.structure?.name&&/custom structure/i.test(context.structure.name)&&!String(quotationPreviewState.customSpecs||'').trim())throw Error('Custom structure specifications are required.');
 if(!context.rows.some(row=>!row.omitted))throw Error('Add at least one BOM material before calculating price.');
 if(!Number.isFinite(context.dcCapacity)||context.dcCapacity<=0)throw Error('The selected system configuration needs a valid DC capacity.');
 validateMilestones(context.paymentTemplate.milestones);
 const materialMap=new Map(context.materials.map(item=>[item.id,item]));
 const lines=context.rows.filter(row=>!row.omitted).map(row=>{
  const material=materialMap.get(row.material.id);
  return {description:row.source.description||material.description,quantity:validateBomQuantity(row.quantity,row.uom),unitCost:num(material.purchaseCost),unitSellingPrice:num(row.unitPrice),included:row.included}
 });
 if(quotationPreviewState.override&&lines.some(line=>line.unitCost<=0))throw Error('Purchase costs must be configured for every included material before an override can be validated.');
 const overrideReason=String(quotationPreviewState.overrideReason||'').trim(),authorizedBelowCost=quotationPreviewState.override&&businessManager()&&overrideReason;
 const chargeDefinitions=[['installation','Installation'],['otherAccessories','Other accessories'],['civilWork','Civil work'],['transportation','Transportation']];
 const additionalCosts=chargeDefinitions.flatMap(([id,description])=>{
  const raw=quotationPreviewState.chargeAmounts?.[id]??'';
  if(raw==='')return [];
  const sellingPrice=Number(raw);
  if(!Number.isFinite(sellingPrice)||sellingPrice<0)throw Error(`${description} charge must be zero or a positive amount.`);
  return sellingPrice>0?[{description,cost:sellingPrice,sellingPrice}]:[]
 });
 const pricing=calculateQuotationPricing({pricingMethod:'material-selling-prices',lines,additionalCosts,allowBelowCost:Boolean(authorizedBelowCost),paymentMilestones:context.paymentTemplate.milestones});
 let taxableValue=pricing.grossSellingPrice,priceOverride=null;
 if(quotationPreviewState.override){
  const reason=String(quotationPreviewState.overrideReason||'').trim(),amount=Number(quotationPreviewState.revisedPrice);
  if(!reason)throw Error('Enter the price override reason.');
  if(!Number.isFinite(amount)||amount<=0)throw Error('Enter a positive revised selling price excluding GST.');
  if(amount<pricing.totalCost&&!authorizedBelowCost)throw Error('A below-cost override requires Business Owner authorization and a reason.');
  taxableValue=amount;
  priceOverride={amount,reason,approvalStatus:businessManager()?'Approved':'Pending',...(businessManager()?{authorizedBy:uid(),authorizedAt:stamp()}:{submittedBy:uid(),submittedAt:stamp()})}
 }
 const tax=calculateConfiguredTax(taxableValue,context.gstProfile,false),paymentPlan=[];
 let allocated=0;
 context.paymentTemplate.milestones.forEach((milestone,index,array)=>{
  const amount=index===array.length-1?Math.round((tax.total-allocated+Number.EPSILON)*100)/100:Math.round((tax.total*num(milestone.percent)/100+Number.EPSILON)*100)/100;
  allocated+=amount;
  paymentPlan.push({name:milestone.name,percent:num(milestone.percent),amount})
 });
 return {pricing,tax,taxableValue,price:tax.total,paymentPlan,priceOverride}
}
function quotationPreviewMoney(value){return '₹'+num(value).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}
function renderQuotationPreview(){
 const context=quotationPreviewContext(),state=quotationPreviewState,currentCalculation=state.calculation;
 const qSelect=(id,label,options,value,display=item=>item.name,required=true)=>`<div><label for="${id}">${label}${required?' *':''}</label><select id="${id}" data-qwf-field="${id}" ${options.length?'':'disabled'}>${options.map(item=>`<option value="${esc(item.id)}" ${String(item.id)===String(value)?'selected':''} ${item.unavailable?'disabled':''}>${esc(display(item))}</option>`).join('')||'<option value="">No active records</option>'}</select></div>`;
 const systemTypeOptions=[...new Set(context.systems.map(item=>item.systemType).filter(Boolean))].map(type=>({id:type,name:type}));
 const capacityOptions=quotationCapacityOptions(state.systemType),panelClassificationOptions=['DCR','NDCR'].map(value=>({id:value,name:value}));
 const chargeDefinitions=[['installation','Installation'],['otherAccessories','Other accessories'],['civilWork','Civil work'],['transportation','Transportation']];
 const selectionMarkup=context.rows.length?`<div class="qwf-tablewrap"><table><thead><tr><th>Inventory product</th><th>Quantity</th><th>UOM</th><th class="num">Unit price (₹)</th><th class="num">Amount (₹)</th></tr></thead><tbody>${context.rows.map(row=>{
  const qty=Number(row.quantity),amount=!row.omitted&&Number.isFinite(qty)&&row.unitPrice>0?qty*row.unitPrice:null;
  const optionalToggle=row.mandatory?'':`<label class="qwf-optional"><input type="checkbox" data-qwf-optional="${esc(row.sourceRowId)}" ${row.omitted?'':'checked'}> Optional</label>`;
  return `<tr class="${row.omitted?'qwf-row-omitted':''}"><td>${optionalToggle}<strong>${esc(row.material.description)}</strong>${row.material.brand?`<small>${esc(row.material.brand)}</small>`:''}</td><td><input data-qwf-quantity="${esc(row.sourceRowId)}" type="number" min="${isMeterQuantityUnit(row.uom)?'0.01':'1'}" step="${isMeterQuantityUnit(row.uom)?'0.01':'1'}" value="${esc(row.quantity)}" ${row.omitted?'disabled':''} aria-label="Quantity for ${esc(row.material.description)}"></td><td>${esc(row.uom||'—')}</td><td class="num">${row.unitPrice>0?quotationPreviewMoney(row.unitPrice):row.included?'<span class="qwf-muted">Included</span>':'<span class="qwf-muted">Rate unavailable</span>'}</td><td class="num">${row.omitted?'Not included':amount!==null?quotationPreviewMoney(amount):row.included?'<span class="qwf-muted">Included</span>':'<span class="qwf-muted">Resolve quantity / rate</span>'}</td></tr>`
 }).join('')}</tbody></table></div>`:'<p class="qwf-warning">Select an active BOM template containing products from Inventory.</p>';
 const pricingText=currentCalculation?quotationPreviewMoney(currentCalculation.pricing.grossSellingPrice):'—',taxableText=currentCalculation?quotationPreviewMoney(currentCalculation.taxableValue):'—',taxText=currentCalculation?quotationPreviewMoney(currentCalculation.tax.taxAmount):'—',totalText=currentCalculation?quotationPreviewMoney(currentCalculation.price):'—';
 const status=state.error||context.errors[0]||context.quantityError||(currentCalculation?'Calculated · Product and service prices validated':'Calculate price before generating quotation.');
 const footStatus=currentCalculation?'Draft · Ready to generate':'Draft · Price not calculated';
 const paymentRows=context.paymentTemplate?(context.paymentTemplate.milestones||[]).map((milestone,index,array)=>{
  let amount='—';
  if(currentCalculation){
   const saved=currentCalculation.paymentPlan[index];
   amount=quotationPreviewMoney(saved?.amount||0)
  }
  return `<tr><td>${esc(milestone.name)}</td><td class="num">${num(milestone.percent)}%</td><td class="num">${amount}</td></tr>`
 }).join(''):'<tr><td colspan="3">No active payment milestone template is configured.</td></tr>';
 const dialogSummary=currentCalculation?`<div class="qwf-sum"><div class="qwf-line"><span>Product and service selling price</span><b>${quotationPreviewMoney(currentCalculation.pricing.grossSellingPrice)}</b></div><div class="qwf-line"><span>Taxable amount</span><b>${quotationPreviewMoney(currentCalculation.tax.taxableValue)}</b></div><div class="qwf-line"><span>GST (${num(currentCalculation.tax.effectiveRate).toFixed(2)}%)</span><b>${quotationPreviewMoney(currentCalculation.tax.taxAmount)}</b></div><div class="qwf-line qwf-grand"><span>Total amount</span><span>${quotationPreviewMoney(currentCalculation.price)}</span></div></div>`:'';
 const canGenerate=Boolean(currentCalculation&&!context.errors.length&&!context.quantityError);
 const chargeFields=chargeDefinitions.map(([id,label])=>{const value=state.chargeAmounts?.[id]??0;return `<label>${esc(label)} cost (₹)<input type="number" min="0" step="0.01" data-qwf-charge="${id}" value="${esc(value)}"></label>`}).join('');
 return `<div class="quotation-preview-wireframe"><div class="qwf-main"><div class="qwf-page-toolbar"><div><h1>Create new quotation</h1><p>Select an active BOM template; products, rates, and UOMs are read from Inventory.</p></div><button class="btn subtle" type="button" data-page-go="quotations">← Quotations</button></div>
 <section class="qwf-panel"><h2>01 · Customer and capacity</h2><div class="qwf-grid">${qSelect('customer','CRM lead',context.leads,state.leadId,item=>item.name)}${qSelect('bomTemplateId','BOM template',context.templates,state.bomTemplateId,item=>item.name)}${qSelect('type','System type',systemTypeOptions,state.systemType,item=>item.name)}${qSelect('capacity','Select capacity',capacityOptions,state.capacityChoiceId,item=>`${item.nominalCapacityKw} kW · ${item.phase}`)}${qSelect('panelClassification','Panel classification',panelClassificationOptions,state.panelClassification,item=>item.name)}</div><p class="qwf-note">Customer details come from the selected CRM lead, which keeps this quotation linked to the sales pipeline.</p><p class="qwf-note">Capacity options are fixed from 2–100 kW: 2–5 kW offer single- and three-phase choices; 6–100 kW offer three-phase only. The selected BOM template applies to this quotation.</p></section>
 <section class="qwf-panel"><h2>02 · Select materials and quantities</h2>${selectionMarkup}<p id="ratings" class="qwf-note">Actual DC capacity: ${context.dcCapacity>0?`${num(context.dcCapacity).toFixed(3)} kWp`:'Unavailable · selected inventory panel needs capacity in kWp'} · Nominal AC rating: ${context.acCapacity?`${context.acCapacity} kW`:'Unavailable'}.</p></section>
 <section class="qwf-panel"><h2>03 · Structure, scope and additional charges</h2><div class="qwf-grid">${chargeFields}</div><label for="customSpecs" class="qwf-top-label">Custom structure specifications</label><textarea id="customSpecs" data-qwf-field="customSpecs">${esc(state.customSpecs||'')}</textarea><p class="qwf-note">Enter amounts only for services not already included in selected product prices or BOM materials.</p></section>
 <section class="qwf-panel"><h2>04 · Pricing</h2><div class="qwf-grid"><div><label class="qwf-checkbox"><input type="checkbox" id="override" data-qwf-field="override" ${state.override?'checked':''}> Override pricing</label><div id="overrideFields" class="${state.override?'':'hidden'}"><label for="revised">Revised selling price excluding GST</label><input id="revised" data-qwf-field="revisedPrice" type="number" min="0.01" step="0.01" value="${esc(state.revisedPrice)}"><label for="reason" class="qwf-top-label">Override reason *</label><textarea id="reason" data-qwf-field="overrideReason">${esc(state.overrideReason)}</textarea><label>Authorization</label><input value="${businessManager()?'Business Owner':'Business Owner approval required'}" readonly></div><label for="gst" class="qwf-top-label">GST percentage</label><input id="gst" type="number" value="${num(context.gstRate).toFixed(2)}" readonly><p>${esc(context.gstProfile?.name||'Active GST profile')} · GST is read from the active profile.</p></div><div class="qwf-sum"><div class="qwf-line"><span>Calculated product + service price</span><b id="subtotal">${pricingText}</b></div><div class="qwf-line"><span>Taxable amount</span><b id="taxable">${taxableText}</b></div><div class="qwf-line"><span>GST amount</span><b id="tax">${taxText}</b></div><div class="qwf-line qwf-grand"><span>Total amount</span><span id="total">${totalText}</span></div></div></div><div id="status" class="${state.error||context.errors.length||context.quantityError?'qwf-warning':'qwf-note'}">${esc(status)}</div></section>
 <section class="qwf-panel"><h2>05 · Payment milestones</h2><label for="paymentTemplateId">Select payment milestones *</label><select id="paymentTemplateId" data-qwf-field="paymentTemplateId" ${context.paymentTemplates.length?'':'disabled'}>${context.paymentTemplates.map(template=>`<option value="${esc(template.id)}" ${template.id===state.paymentTemplateId?'selected':''}>${esc(template.name)}</option>`).join('')||'<option value="">No active template</option>'}</select><div class="qwf-tablewrap"><table><thead><tr><th>Milestone</th><th class="num">Percentage</th><th class="num">Amount (₹)</th></tr></thead><tbody id="payments">${paymentRows}</tbody></table></div></section></div>
 <div class="qwf-foot"><span id="footstatus">${esc(footStatus)}</span><div class="qwf-bar"><button class="btn subtle" type="button" data-qwf-reset>Reset form</button><button class="btn primary qwf-primary" id="calculate" type="button" data-qwf-calculate>Calculate price</button><button class="btn primary qwf-primary" id="generate" type="button" data-qwf-generate ${canGenerate?'':'disabled'}>Generate Quotation →</button></div></div>
 <dialog id="preview" class="qwf-dialog"><h2>Quotation preview</h2><p id="previewtext">${esc(`${state.customerName||context.lead?.customerName||'Customer'} · ${state.customerPhone||context.lead?.phone||''} · ${context.system?.systemType||''} ${context.system?.nominalCapacityKw||''} kW · ${context.structureRecord?.name||''}`)}</p><div id="previewbody">${dialogSummary}</div><p class="qwf-note">Generation saves a quotation snapshot of the selected material, GST and milestone masters and opens the customer quotation PDF.</p><div class="qwf-bar"><button class="btn subtle" type="button" data-qwf-close>Close</button><button class="btn primary qwf-primary" type="button" data-qwf-save-quotation ${canGenerate?'':'disabled'}>Save & Print quotation</button></div></dialog></div>`
}
async function saveMaterialMasterQuotation(){
 const context=quotationPreviewContext(),calculation=quotationPreviewPrice(context),state=quotationPreviewState,lead=context.lead,existing=state.existingId?db.quotations.find(item=>item.id===state.existingId):null,prior=existing||state.sourceRecord;
 if(state.existingId&&!existing)throw Error('The draft quotation no longer exists. Refresh and retry.');
 if(existing&&normalizeQuotationStatus(existing.status)!=='Draft')throw Error('Only draft quotations can be edited. Create a revision instead.');
 const materialIdsByBomItem=Object.fromEntries(context.rows.map(row=>[row.sourceRowId,row.material.id]));
 const bomQuantities=Object.fromEntries(context.rows.map(row=>[row.sourceRowId,num(row.quantity)]));
 const materials=context.rows.filter(row=>!row.omitted).map(row=>row.bomItem);
 const chargeDefinitions=[['installation','Installation'],['otherAccessories','Other accessories'],['civilWork','Civil work'],['transportation','Transportation']];
 const additionalCosts=chargeDefinitions.flatMap(([id,label])=>{
  const amount=Number(state.chargeAmounts?.[id]||0),description=label;
  return amount>0?[{description,cost:amount,sellingPrice:amount}]:[]
 });
 const chargeComponents=additionalCosts.map(item=>({description:item.description,quantity:1,uom:'lot',customerUnitPrice:item.sellingPrice,quotationUnitPrice:item.sellingPrice,included:false}));
 const components=[...materials,...chargeComponents],price=calculation.price;
 const subsidy=calculateConfiguredSubsidy(activeQuotationConfigurations('subsidyConfigurations'),context.selection,lead.category,prior?.customerState||'',today());
 const systemProduct=`${context.template.name} · ${context.system.name} · ${context.structureRecord.name}`;
 const lineItem={configurationPackage:true,productName:systemProduct,quantity:1,unit:'package',unitPrice:calculation.taxableValue,gstProfileId:context.gstProfile.id,gstRate:calculation.tax.effectiveRate,components};
 const taxMode=prior?.taxMode||((db.invoiceSettings?.taxMode||'split')==='igst'?'IGST':'CGST + SGST');
 const companyProfileSnapshot={companyName:db.workspace?.name||companyName(),...(db.workspace?.companyProfile||{})};
 const quotationDefaults=db.workspace?.quotationDefaults||{};
 const data={
  leadId:lead.id,assignedTo:lead.assignedTo,customerDetailsSnapshot:{customerName:String(state.customerName||'').trim(),phone:String(state.customerPhone||'').trim()},
  lineItems:[lineItem],solarPackageId:'',quotationTemplateId:prior?.quotationTemplateId||'',productId:'',productName:systemProduct,quantity:1,
  unitPrice:calculation.taxableValue,taxableValue:calculation.taxableValue,gstRate:calculation.tax.effectiveRate,gstAmount:calculation.tax.taxAmount,
  cgstAmount:taxMode==='IGST'?0:calculation.tax.taxAmount/2,sgstAmount:taxMode==='IGST'?0:calculation.tax.taxAmount/2,igstAmount:taxMode==='IGST'?calculation.tax.taxAmount:0,
  gstBreakdown:calculation.tax.components,centralSubsidy:subsidy.amount,stateSubsidy:num(prior?.stateSubsidy),customerPayable:price,
  effectiveInvestment:Math.max(0,price-subsidy.amount-num(prior?.stateSubsidy)),discountAmount:0,discountReason:'',
  configurationSnapshot:{
   pricingMode:'inventory-products',system:context.system,structure:context.structure,structureMaster:context.structureRecord,
   structureProduct:context.structureProduct,selection:context.selection,bomTemplate:context.template,materials,additionalCosts,
   chargeAmounts:Object.fromEntries(Object.entries(state.chargeAmounts||{}).filter(([id])=>id!=='structure')),gstProfile:context.gstProfile,tax:calculation.tax,pricing:calculation.pricing,
   priceOverride:calculation.priceOverride,paymentTemplate:context.paymentTemplate,paymentPlan:calculation.paymentPlan,
   materialIdsByBomItem,bomQuantities,omittedBomItemIds:[...state.omittedRowIds],optionalTouchedBomItemIds:[...state.optionalTouchedIds],
   customStructureSpecifications:state.customSpecs||'',snapshotAt:stamp()
  },
  systemConfigurationId:context.system.id,panelClassification:context.system.panelClassification,phase:context.system.phase,
  structureConfigurationId:context.structureRecord.id,supplyScope:context.structureRecord.supplyScope,
  batteryConfiguration:batteryConfigurationForSystem(context.system),bomTemplateId:context.template.id,bomUserQuantities:bomQuantities,
  optionalUpgradeIds:[],quoteMode:'inventory-products',paymentTemplateId:context.paymentTemplate.id,paymentPlan:calculation.paymentPlan,
  customerState:prior?.customerState||'',taxMode,contractBasis:prior?.contractBasis||'GST exclusive',
  initialDepositPercent:num(prior?.initialDepositPercent??20),systemType:context.system.systemType,capacityKw:context.dcCapacity,
  price,status:calculation.priceOverride&&!businessManager()?'Pending Approval':'Draft',validUntil:existing?.validUntil||isoOffset(30),
  notes:prior?.notes||[quotationDefaults.scopeInclusions,`Structure scope: ${context.structureRecord.name}.${state.customSpecs?` Custom specifications: ${state.customSpecs}`:''}`].filter(Boolean).join('\n'),
  termsAndConditions:prior?.termsAndConditions||quotationDefaults.termsAndConditions||'',paymentTerms:prior?.paymentTerms||'',customerScope:prior?.customerScope||'',
  companyScope:prior?.companyScope||'',exclusions:prior?.exclusions||'',warranty:prior?.warranty||'',bankDetails:prior?.bankDetails||'',
  authorizedSignatory:prior?.authorizedSignatory||companyProfileSnapshot.authorizedSignatory||'',companyProfileSnapshot:prior?.companyProfileSnapshot||companyProfileSnapshot,updatedAt:stamp()
 };
 if(state.revisionOf)data.revisionOf=state.revisionOf;
 if(existing){data.version=num(existing.version||1);data.createdAt=existing.createdAt;data.createdBy=existing.createdBy}
 else{data.version=state.version||1;data.createdAt=stamp();data.createdBy=uid()}
 const id=await writeRecord('quotations',data,state.existingId||'');
 await syncLeadStatus(lead.id);
 quotationPreviewState=null;
 goPage('quotations');
 toast(data.status==='Pending Approval'?'Quotation submitted for Business Owner approval.':'Quotation saved.');
 if(data.status!=='Pending Approval')printQuote(id)
}
function progress(project){if(project&&Array.isArray(project.milestones))return Math.round(project.milestones.filter(item=>item.status==='Completed').length/INSTALLSTATUS.length*100);const stage=INSTALLSTATUS.indexOf(typeof project==='string'?project:project?.status);return Math.round((Math.max(0,stage)+1)/INSTALLSTATUS.length*100)}
function technicalPanelCount(project){
 const quote=(db.quotations||[]).find(item=>item.id===project.quotationId);
 const system=quote?.configurationSnapshot?.system||{};
 const count=num(system.panelQuantity);
 return Number.isInteger(count)&&count>0?count:null
}
function technicalBatteryRequired(project){
 const quote=(db.quotations||[]).find(item=>item.id===project.quotationId),system=quote?.configurationSnapshot?.system||{};
 return num(system.batteryQuantity)>0||/hybrid|off-grid/i.test(`${quote?.systemType||''} ${system.systemType||''}`)
}
function technicalProject(projectId=technicalProjectId){return (db.installations||[]).find(item=>item.id===projectId)}
function renderTechnicalHome(){
 const projects=matching(visible(db.installations||[]),project=>[leadOf(project.leadId)?.customerName,project.id,project.status,project.installer].join(' '));
 const rows=projects.map(project=>{
  const lead=leadOf(project.leadId),record=(db.technicalInstallations||[]).find(item=>item.projectId===project.id),owner=personOf(project.assignedTo);
  return `<tr><td><strong>${esc(lead?.customerName||'Customer')}</strong><small>${esc(projectReference(project))} · ${esc(lead?.city||'')}</small></td><td>${fmtKw(project.capacityKw)}</td><td>${esc(owner)}</td><td>${tag(record?.status||'NOT STARTED')}</td><td>${record?.updatedAt?dateLabel(record.updatedAt.slice(0,10)):'—'}</td><td><button class="cell-action" data-technical-open="${esc(project.id)}">${record?'Open installation':'Start installation'}</button></td></tr>`
 }).join('');
 return `<div class="stat-grid">${displayCard('Assigned projects',String(projects.length),'Projects available to your role','▧','blue')}${displayCard('Awaiting review',String(projects.filter(project=>(db.technicalInstallations||[]).some(record=>record.projectId===project.id&&record.status==='AWAITING_REVIEW')).length),'Supervisor action required','◷','orange')}${displayCard('Approved',String(projects.filter(project=>(db.technicalInstallations||[]).some(record=>record.projectId===project.id&&record.status==='APPROVED')).length),'Technical records approved','✓','green')}${displayCard('Open work',String(projects.filter(project=>!(db.technicalInstallations||[]).some(record=>record.projectId===project.id&&record.status==='APPROVED')).length),'Draft, returned or not started','⌂','violet')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Technical installation work queue</div><div class="panel-subtitle">Projects are restricted to the signed-in user’s tenant and assignment.</div></div>${filterBar('Search customer or project...',[],'All statuses')}</div>${table(['Project / customer','System','Assigned technician','Technical status','Last updated','Action'],rows)}</div>`
}
const technicalRecordLocked=()=>technicalDraft?.status==='APPROVED'||technicalDraft?.status==='AWAITING_REVIEW';
function technicalField(label,key,value='',type='text',extra=''){
 return `<label class="form-field">${esc(label)}<input data-technical-field="${esc(key)}" type="${type}" value="${esc(value)}" ${extra} ${technicalRecordLocked()?'disabled':''}></label>`
}
function technicalOption(value,label,current){return `<option value="${esc(value)}" ${current===value?'selected':''}>${esc(label)}</option>`}
function technicalSelect(label,key,options,current){
 return `<label class="form-field">${esc(label)}<select data-technical-field="${esc(key)}" ${technicalRecordLocked()?'disabled':''}>${options.map(option=>technicalOption(option.value,option.label,current)).join('')}</select></label>`
}
function renderTechnicalStep(project,record){
 const lead=leadOf(project.leadId),fields=record.fields||{},quote=(db.quotations||[]).find(item=>item.id===project.quotationId),locked=technicalRecordLocked();
 if(!fields.installationDate)fields.installationDate=today();
 if(!fields.siteReference&&lead?.city)fields.siteReference=lead.city;
 switch(technicalStep){
  case 0:return `<div class="form-grid">${technicalField('Project ID','projectId',projectReference(project),'text','readonly')}${technicalField('Customer','customerName',lead?.customerName||'','text','readonly')}${technicalField('Site address / city','siteAddress',[lead?.address,lead?.city].filter(Boolean).join(', ')||'','text','readonly')}${technicalField('Assigned technician','assignedName',personOf(project.assignedTo),'text','readonly')}${technicalField('Installation date','installationDate',fields.installationDate||today(),'date','required')}${technicalField('Location / GPS reference','siteReference',fields.siteReference||lead?.city||'','text','placeholder="Enter an authorized site reference" required')}</div><label class="technical-check"><input type="checkbox" data-technical-field="siteConfirmed" ${fields.siteConfirmed?'checked':''} ${locked?'disabled':''}> Confirm the correct customer and installation site</label><div class="info-note">Capture location only with permission. Record discrepancies for supervisor review. Do not invent coordinates.</div>`;
  case 1:return `<div class="technical-scan"><video id="technical-camera" playsinline muted></video><div class="technical-scan-overlay">QR scanner · use camera or enter serial manually</div></div><div class="head-actions"><button class="btn subtle" type="button" data-technical-camera-start ${locked?'disabled':''}>Start camera scanner</button><button class="btn subtle" type="button" data-technical-camera-stop ${locked?'disabled':''}>Stop camera</button></div><div class="form-grid">${technicalField('Module serial number','panelSerialInput','','text','autocomplete="off" placeholder="Scan or enter unique serial"')}</div><div class="head-actions"><button class="btn primary" type="button" data-technical-add-panel ${locked?'disabled':''}>Add module serial</button></div><div class="info-note">Approved panel quantity: ${technicalPanelCount(project)??'Not available from the accepted quotation snapshot'} · ${record.panelSerials.length} registered. Repeated serials and BOM overruns are rejected.</div><div class="technical-serial-list">${record.panelSerials.map((serial,index)=>`<div class="technical-list-row"><span><strong>${index+1}.</strong> ${esc(serial)}</span><button class="cell-action" type="button" data-technical-remove-panel="${index}" ${locked?'disabled':''}>Remove</button></div>`).join('')||'<p class="muted-small">No module serials registered yet.</p>'}</div>`;
  case 2:{
   const eqOptions=[{value:'',label:'Select verification'},{value:'MATCHES_BOM',label:'Matches approved BOM'},{value:'DEVIATION',label:'Deviation · resolve before submission'},{value:'NOT_APPLICABLE',label:'Not applicable · justification required'}];
   const equipment=TECHNICAL_EQUIPMENT.concat(technicalBatteryRequired(project)?['Battery / BMS']:[]);
   return `<div class="form-grid">${technicalField('Inverter manufacturer','inverterMake',fields.inverterMake||'','text','required')}${technicalField('Model','inverterModel',fields.inverterModel||'','text','required')}${technicalField('Inverter serial number','inverterSerial',fields.inverterSerial||'','text','required')}${technicalField('Rated AC capacity','inverterCapacity',String(quote?.configurationSnapshot?.system?.inverterCapacityKw||quote?.capacityKw||project.capacityKw||''),'text','readonly')}${technicalSelect('Phase','phase',[{value:'',label:'Select phase'},{value:'Single Phase',label:'Single phase'},{value:'Three Phase',label:'Three phase'}],fields.phase||'')}${technicalSelect('Monitoring setup','monitoring',[{value:'',label:'Select status'},{value:'CONFIGURED',label:'Configured'},{value:'PENDING',label:'Pending'},{value:'NOT_APPLICABLE',label:'Not applicable'}],fields.monitoring||'')}</div><h3 class="section-caption">Balance of system · verify against approved BOM</h3>${equipment.map((item,index)=>`<div class="technical-list-row"><strong>${esc(item)}</strong>${technicalSelect('Verification',`equipment:${item}`,eqOptions,record.equipmentChecks[item]||'')}</div>`).join('')}${technicalField('Deviation / N/A justification','equipmentNotes',fields.equipmentNotes||'','text','placeholder="Explain any deviation or not-applicable item"')}<div class="info-note">Hybrid / off-grid systems include battery and BMS verification. A recorded deviation must be resolved and verified against the approved design before submission.</div>`
  }
  case 3:{
   const options=[{value:'',label:'Select result'},{value:'PASS',label:'Pass'},{value:'FAIL',label:'Fail · blocks progression'},{value:'NOT_APPLICABLE',label:'Not applicable · justification required'}];
   return `${TECHNICAL_CHECKS.map((item,index)=>`<div class="technical-list-row"><span>${esc(item)}</span>${technicalSelect('Result',`quality:${item}`,options,record.qualityChecks[item]||'')}</div>`).join('')}${technicalField('Exception notes','qualityNotes',fields.qualityNotes||'','text','placeholder="Explain any N/A result or rectification"')}<div class="info-note warning-note">Safety-critical failures block submission. Only qualified personnel should certify the installation checks.</div>`
  }
  case 4:return `<div class="info-note warning-note">Record actual instrument readings only. Follow the approved test procedure and engineer-approved acceptance limits. This form does not prescribe thresholds or authorize live-grid testing.</div><div class="form-grid">${technicalField('String / MPPT reference','stringReference',fields.stringReference||'','text','required placeholder="e.g. String 1 / MPPT 1"')}${technicalField('Open circuit voltage (V)','voc',fields.voc??'','number','min="0" step="any" required')}${technicalField('String current (A), as applicable','current',fields.current??'','number','min="0" step="any" required')}${technicalField('Insulation resistance (MΩ)','insulation',fields.insulation??'','number','min="0" step="any" required')}${technicalField('Earth resistance (Ω)','earth',fields.earth??'','number','min="0" step="any" required')}${technicalField('AC voltage (V)','acVoltage',fields.acVoltage??'','number','min="0" step="any" required')}${technicalField('Test instrument ID','instrumentId',fields.instrumentId||'','text','required')}${technicalSelect('Engineer result','testResult',[{value:'',label:'Select result'},{value:'PASS',label:'Pass'},{value:'FAIL',label:'Fail'},{value:'PENDING',label:'Pending'}],fields.testResult||'')}</div>${technicalField('Qualified engineer name / reference','engineerName',fields.engineerName||'','text','required')}<div class="info-note">Add a separate record per string, MPPT or earth point where applicable. Measurement is not proof of regulatory commissioning.</div>`;
  case 5:return `<div class="technical-photo-grid">${TECHNICAL_PHOTOS.map((label,index)=>{const photo=record.photos[index],preview=photo?.demoData||window.__technicalPhotoUrls?.[photo?.storagePath]||'';return `<label class="technical-photo-card">${preview?`<img data-technical-photo-preview="${index}" src="${esc(preview)}" alt="${esc(label)}">`:'<span class="technical-photo-placeholder">▧</span>'}<strong>${esc(label)}</strong><small>${photo?'Evidence attached':'Required evidence'}</small><input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" data-technical-photo="${index}" aria-label="${esc(label)}" ${locked?'disabled':''}></label>`}).join('')}</div><div class="info-note">Photos are private to the assigned project team. Live uploads are stored in the company’s Firebase Storage bucket; sample demo images stay in this browser.</div>`;
  case 6:return `<div class="technical-checklist"><label><input type="checkbox" data-technical-field="guidance" ${fields.guidance?'checked':''} ${locked?'disabled':''}> Customer received operation and safety guidance</label><label><input type="checkbox" data-technical-field="warrantyShared" ${fields.warrantyShared?'checked':''} ${locked?'disabled':''}> Warranty and service contact shared</label><label><input type="checkbox" data-technical-field="installationAcknowledged" ${fields.installationAcknowledged?'checked':''} ${locked?'disabled':''}> Customer acknowledged the physical installation</label></div><div class="form-grid">${technicalField('Customer / representative','customerName',fields.customerName||'','text','required')}${technicalField('Acknowledgement date','acknowledgementDate',fields.acknowledgementDate||today(),'date','required')}</div><label class="form-field">Customer signature <canvas class="technical-signature" id="technical-signature" width="700" height="140" aria-label="Customer signature canvas"></canvas></label><div class="head-actions"><button class="btn subtle" type="button" data-technical-clear-signature ${locked?'disabled':''}>Clear signature</button><span class="muted-small">${record.signatureData?'Signature captured':'Sign above using touch or pointer'}</span></div><div class="info-note">Installation acknowledgement does not constitute DISCOM commissioning, meter approval, or regulatory acceptance.</div>`;
  case 7:{
   const errors=validateTechnicalStep(7,record,{expectedPanels:technicalPanelCount(project),includeBattery:technicalBatteryRequired(project)});
   const review=record.status==='AWAITING_REVIEW'&&['business_owner','admin','sales_manager','project_manager','super_admin'].includes(currentUser?.role);
   return `<h3>Submission readiness</h3>${TECHNICAL_STEPS.slice(0,7).map((item,index)=>`<div class="technical-list-row"><span>${index+1}. ${esc(item.title)}</span><span class="${record.completedSteps.includes(index)?'technical-good':'technical-pending'}">${record.completedSteps.includes(index)?'Complete':'Pending'}</span><button class="cell-action" type="button" data-technical-step="${index}">Review</button></div>`).join('')}<div class="info-note">Project, equipment register, quality checks, test readings, photographs, customer acknowledgement and change history are included in the review record.</div><label class="technical-check"><input type="checkbox" data-technical-field="accuracyDeclaration" ${fields.accuracyDeclaration?'checked':''} ${locked?'disabled':''}> I confirm these records are accurate and ready for supervisor review.</label>${errors.length?`<div class="info-note warning-note"><strong>Not ready:</strong> ${errors.length} outstanding requirement${errors.length===1?'':'s'} remain. Review each section before submitting.</div>`:'<div class="info-note">All required sections are complete and ready to submit.</div>'}${review?`<section class="technical-review"><h3>Supervisor review</h3><div class="info-note">${record.changeRequest?`Changes requested: ${esc(record.changeRequest)}`:'Submitted for technical approval.'}</div><div class="head-actions"><button class="btn primary" type="button" data-technical-review="APPROVE">Approve technical record</button><button class="btn subtle" type="button" data-technical-review="REQUEST_CHANGES">Request changes</button></div></section>`:''}`;
  }
  default:return '';
 }
}
function renderTechnicalInstallation(){
 const project=technicalProject();
 if(!project)return renderTechnicalHome();
 if(!visible([project]).length)return '<div class="panel pad"><h2>Project unavailable</h2><p>You do not have access to this project.</p><button class="btn subtle" type="button" data-technical-back>Back to project queue</button></div>';
 if(!technicalDraft||technicalDraft.projectId!==project.id)technicalDraft=createTechnicalInstallation(project,(db.technicalInstallations||[]).find(item=>item.projectId===project.id),{tenantId:tenantId(),actorId:uid()});
 const lead=leadOf(project.leadId),status=technicalDraft.status,locked=technicalRecordLocked(),steps=TECHNICAL_STEPS.map((item,index)=>`<button class="technical-step ${index===technicalStep?'active':''} ${technicalDraft.completedSteps.includes(index)?'complete':''}" type="button" data-technical-step="${index}"><span>${technicalDraft.completedSteps.includes(index)?'✓':String(index+1).padStart(2,'0')}</span>${esc(item.title)}</button>`).join('');
 if(technicalStep===6)requestAnimationFrame(initializeTechnicalSignature);
 const livePhotoLoads=Object.values(technicalDraft.photos||{}).filter(photo=>photo?.storagePath&&!window.__technicalPhotoUrls?.[photo.storagePath]);
 if(livePhotoLoads.length&&!isDemo)loadTechnicalPhotoPreviews(livePhotoLoads);
 return `<div class="technical-project-summary"><div><small>PROJECT / CUSTOMER</small><strong>${esc(projectReference(project))} · ${esc(lead?.customerName||'Customer')}</strong><span>${esc([lead?.city,lead?.phone].filter(Boolean).join(' · ')||'')}</span></div><div><small>SYSTEM</small><strong>${fmtKw(project.capacityKw)} · ${esc(quoteTypeForProject(project))}</strong><span>${esc(personOf(project.assignedTo))} · Target ${dateLabel(project.targetDate)}</span></div><div><small>TECHNICAL STATUS</small>${tag(status.replaceAll('_',' '))}<span>Draft v${technicalDraft.version} · Last updated ${technicalDraft.updatedAt?dateLabel(technicalDraft.updatedAt.slice(0,10)):'Not saved'}</span></div></div><div class="technical-workspace"><nav class="technical-step-nav" aria-label="Installation sections">${steps}</nav><section class="technical-step-panel"><div class="technical-step-heading"><div><small>SECTION ${String(technicalStep+1).padStart(2,'0')} OF ${TECHNICAL_STEPS.length}</small><h2>${esc(TECHNICAL_STEPS[technicalStep].title)}</h2><p>${esc(TECHNICAL_STEPS[technicalStep].description)}</p></div><span class="muted-small">${technicalDraft.completedSteps.length} of 8 complete</span></div>${renderTechnicalStep(project,technicalDraft)}<div class="technical-validation" id="technical-validation" role="status"></div><div class="technical-footer"><button class="btn subtle" type="button" data-technical-back-step ${technicalStep===0?'disabled':''}>← Back</button><button class="btn subtle" type="button" data-technical-save ${locked?'disabled':''}>Save draft</button>${technicalStep===7?`<button class="btn primary" type="button" data-technical-submit ${locked?'disabled':''}>Submit for approval</button>`:`<button class="btn primary" type="button" data-technical-next ${locked?'disabled':''}>Save & next →</button>`}</div><p class="technical-save-status">${isDemo?'Demo records are stored in this browser.':`Tenant-scoped records · ${esc(companyName())}`}</p></section></div>${status==='APPROVED'?'<div class="info-note">This technical record is approved and read-only.</div>':status==='AWAITING_REVIEW'?'<div class="info-note">Submitted for supervisor review. This record is read-only until a decision is recorded.</div>':''}<button class="btn subtle" type="button" data-technical-back>← Return to project queue</button>`;
}
function initializeTechnicalSignature(){
 const canvas=$('#technical-signature');if(!canvas)return;
 const context=canvas.getContext('2d');if(!context)return;
 context.strokeStyle='#143b4a';context.lineWidth=2;context.lineCap='round';
 const signature=technicalDraft?.signatureData;
 const drawSignature=imageSource=>{if(imageSource){const image=new Image();image.onload=()=>context.drawImage(image,0,0,canvas.width,canvas.height);image.src=imageSource}};
 const imageSource=signature?.demoData||signature?.pendingData||window.__technicalPhotoUrls?.[signature?.storagePath]||'';
 if(imageSource)drawSignature(imageSource);
 else if(signature?.storagePath&&!isDemo)fb.storageApi.getDownloadURL(fb.storageApi.ref(fb.storage,signature.storagePath)).then(url=>{window.__technicalPhotoUrls=window.__technicalPhotoUrls||{};window.__technicalPhotoUrls[signature.storagePath]=url;drawSignature(url)}).catch(error=>console.warn('Unable to load private signature preview',error));
 if(technicalRecordLocked())return;
 let drawing=false;
 const point=event=>{const rect=canvas.getBoundingClientRect();return [(event.clientX-rect.left)*canvas.width/rect.width,(event.clientY-rect.top)*canvas.height/rect.height]};
 canvas.onpointerdown=event=>{drawing=true;canvas.setPointerCapture(event.pointerId);context.beginPath();context.moveTo(...point(event))};
 canvas.onpointermove=event=>{if(!drawing)return;context.lineTo(...point(event));context.stroke()};
 canvas.onpointerup=()=>{if(!drawing)return;drawing=false;technicalDraft.signatureData={pendingData:canvas.toDataURL('image/png')};technicalDraft.completedSteps=technicalDraft.completedSteps.filter(index=>index!==6)}
}
function quoteTypeForProject(project){
 const quote=(db.quotations||[]).find(item=>item.id===project.quotationId);
 return quote?.systemType||'Solar installation'
}
function renderInstallations(){let rows=matching(visible(db.installations),p=>[leadOf(p.leadId)?.customerName,projectReference(p),p.installer,p.status].join(' '));return `<div class="stat-grid">${displayCard('Total projects',String(rows.length),'Confirmed installations','▧','blue')}${displayCard('Capacity booked',fmtKw(rows.reduce((s,p)=>s+num(p.capacityKw),0)),'Combined solar capacity','☀','green')}${displayCard('Commissioned',String(rows.filter(p=>p.status==='Handover').length),'Ready or delivered','✓','violet')}${displayCard('In progress',String(rows.filter(p=>p.status!=='Handover').length),'Active installation jobs','◷','orange')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Project delivery tracker</div><div class="panel-subtitle">Ten milestones from material procurement to customer handover. Open the technical installation record for field execution, tests and handover evidence.</div></div>${filterBar('Search projects...',INSTALLSTATUS,'All phases')}</div>${table(['Project','Capacity','EPC / Installer','Target date','Progress','Stage','Technical','Action'],rows.map(p=>{const lead=leadOf(p.leadId),technical=(db.technicalInstallations||[]).find(item=>item.projectId===p.id);return `<tr><td><strong>${esc(lead?.customerName||'—')}</strong><small>${esc(projectReference(p))} · ${esc(lead?.city||'')}</small><small>${phoneLink(lead?.phone)}</small></td><td>${fmtKw(p.capacityKw)}</td><td>${esc(p.installer||'Not assigned')}</td><td>${dateLabel(p.targetDate)}</td><td><span class="progress-track"><i style="width:${progress(p)}%"></i></span>${progress(p)}%</td><td>${tag(p.status)}</td><td>${technical?tag(technical.status.replaceAll('_',' ')):'Not started'}</td><td><button class="cell-action" data-act="edit-installation" data-id="${esc(p.id)}">Update</button><button class="cell-action" data-technical-open="${esc(p.id)}">Technical installation</button><button class="cell-action" data-act="documentation-installation" data-id="${esc(p.id)}">Documentation</button></td></tr>`}).join(''))}</div>`}
const renderTechnicalProjectList=renderInstallations;
renderInstallations=function(){
 if(technicalProjectId)return renderTechnicalInstallation();
 const markup=renderTechnicalProjectList();
 return canManageTeam('project')?markup.replace(/(<button class="cell-action" data-technical-open="([^"]+)">Technical installation<\/button>)/g,'$1<button class="cell-action" data-technical-assign="$2">Assign technician</button>'):markup
};
async function assignTechnicalProject(projectId,technicianId){
 if(!canManageTeam('project'))throw Error('Only a project manager or Business Owner can assign technicians.');
 const project=technicalProject(projectId),technician=db.users.find(user=>user.id===technicianId&&user.active&&canonicalRole(user.role)==='project_executive');
 if(!project||!technician)throw Error('Choose an active project technician.');
 const record=(db.technicalInstallations||[]).find(item=>item.projectId===project.id);
 if(['APPROVED','AWAITING_REVIEW'].includes(record?.status))throw Error('Submitted or approved installation records cannot be reassigned.');
 const updatedAt=stamp();
 if(isDemo){
  Object.assign(project,{assignedTo:technician.id,updatedAt});
  if(record){const index=db.technicalInstallations.indexOf(record);db.technicalInstallations[index]={...record,assignedTo:technician.id,version:Number(record.version||0)+1,updatedAt,auditTrail:[...(record.auditTrail||[]),{action:'TECHNICIAN_REASSIGNED',actorId:uid(),actorName:currentUser.name||'Manager',at:updatedAt,assignedTo:technician.id}]}}
  saveDemo()
 }else{
  const {doc,runTransaction}=fb.api,projectRef=doc(fb.store,'installations',project.id),technicalRef=doc(fb.store,'technicalInstallations',project.id);
  await runTransaction(fb.store,async transaction=>{
   const [projectSnapshot,technicalSnapshot]=await Promise.all([transaction.get(projectRef),transaction.get(technicalRef)]);
   if(!projectSnapshot.exists()||projectSnapshot.data().tenantId!==tenantId())throw Error('Project not found in this workspace.');
   if(technicalSnapshot.exists()){
    const saved=technicalSnapshot.data();if(saved.status==='APPROVED')throw Error('Approved installation records cannot be reassigned.');
    transaction.update(technicalRef,{assignedTo:technician.id,version:Number(saved.version||0)+1,updatedAt,auditTrail:[...(saved.auditTrail||[]),{action:'TECHNICIAN_REASSIGNED',actorId:uid(),actorName:currentUser.name||'Manager',at:updatedAt,assignedTo:technician.id}]})
   }
   transaction.update(projectRef,{assignedTo:technician.id,updatedAt})
  });
  project.assignedTo=technician.id;project.updatedAt=updatedAt;
  if(record){record.assignedTo=technician.id;record.version=Number(record.version||0)+1;record.updatedAt=updatedAt;record.auditTrail=[...(record.auditTrail||[]),{action:'TECHNICIAN_REASSIGNED',actorId:uid(),actorName:currentUser.name||'Manager',at:updatedAt,assignedTo:technician.id}]}
 }
 await createHistory({recordType:'project',recordId:project.id,leadId:project.leadId,assignedTo:technician.id,event:'Technician assigned',comment:`Assigned to ${technician.name}.`});
}
function openTechnicalAssignment(project){
 if(!canManageTeam('project')){toast('Only a project manager or Business Owner can assign technicians.',true);return}
 const technicians=db.users.filter(user=>user.active&&canonicalRole(user.role)==='project_executive').map(user=>({id:user.id,name:user.name}));
 if(!technicians.length){toast('Add an active Project Executive before assigning installation work.',true);goPage('projectTeam');return}
 openModal('Assign project technician','Assignments control who can edit field records and access private installation photos.',select('assignedTo','Project technician',technicians,project.assignedTo||''),async values=>{
  if(values.assignedTo===project.assignedTo)return;
  await assignTechnicalProject(project.id,values.assignedTo);toast('Project technician assigned.');await refresh()
 })
}
function technicalUserCanEdit(project){
 return Boolean(project&&visible([project]).length&&(elevated()||project.assignedTo===uid()))
}
function technicalValidationOptions(project){
 return {expectedPanels:technicalPanelCount(project),includeBattery:technicalBatteryRequired(project)}
}
async function saveTechnicalRecord(){
 const project=technicalProject();
 if(!technicalUserCanEdit(project))throw Error('You no longer have permission to update this project.');
 if(['APPROVED','AWAITING_REVIEW'].includes(technicalDraft.status))throw Error('Submitted or approved installation records are read-only.');
 const previous=(db.technicalInstallations||[]).find(item=>item.projectId===project.id),expectedVersion=Number(technicalDraft.version||0);
 if(Number(previous?.version||0)!==expectedVersion)throw Error('This installation draft changed in another session. Refresh the project before saving.');
 if(technicalDraft.signatureData?.pendingData){
  const blob=await fetch(technicalDraft.signatureData.pendingData).then(response=>response.blob());
  technicalDraft.signatureData={...await uploadTechnicalAsset(blob,'customer-signature'),mimeType:'image/png'}
 }
 const now=stamp(),record={...technicalDraft,tenantId:tenantId(),assignedTo:project.assignedTo||'',leadId:project.leadId,projectId:project.id,id:project.id,updatedAt:now,version:expectedVersion+1,auditTrail:[...(technicalDraft.auditTrail||[]),{action:'DRAFT_SAVED',actorId:uid(),actorName:currentUser.name||'Team member',at:now,step:technicalStep}]};
 if(!record.createdAt){record.createdAt=now;record.createdBy=uid()}
 if(isDemo){
  if(previous){const index=db.technicalInstallations.findIndex(item=>item.projectId===project.id);db.technicalInstallations[index]=record}
  else db.technicalInstallations.unshift(record);
  saveDemo()
 }else{
  const {doc,runTransaction}=fb.api,recordRef=doc(fb.store,'technicalInstallations',project.id),projectRef=doc(fb.store,'installations',project.id);
  await runTransaction(fb.store,async transaction=>{
   const [recordSnapshot,projectSnapshot]=await Promise.all([transaction.get(recordRef),transaction.get(projectRef)]);
   if(!projectSnapshot.exists())throw Error('Project no longer exists.');
   const projectData=projectSnapshot.data();
   if(projectData.tenantId!==tenantId()||projectData.assignedTo!==record.assignedTo)throw Error('The project tenant or technician assignment changed. Refresh and retry.');
   const storedVersion=recordSnapshot.exists()?Number(recordSnapshot.data().version||0):0;
   if(storedVersion!==expectedVersion)throw Error('This installation draft changed in another session. Refresh the project before saving.');
   transaction.set(recordRef,record)
  });
  const index=(db.technicalInstallations||[]).findIndex(item=>item.projectId===project.id);
  if(index>=0)db.technicalInstallations[index]=record;else db.technicalInstallations.unshift(record)
 }
 technicalDraft=record;
 return record
}
function technicalPhotoBlob(file){
 if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type))return Promise.reject(new Error('Choose a JPEG, PNG or WebP image.'));
 if(file.size>8*1024*1024)return Promise.reject(new Error('Images must be 8 MB or smaller.'));
 return new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(new Error('Unable to read the selected image.'));
  reader.onload=()=>{
   const image=new Image();
   image.onerror=()=>reject(new Error('The selected file is not a readable image.'));
   image.onload=()=>{
    const scale=Math.min(1,1600/Math.max(image.width,image.height)),canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const context=canvas.getContext('2d');if(!context){reject(new Error('Image processing is unavailable in this browser.'));return}
    context.drawImage(image,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Unable to prepare the image for upload.')),'image/jpeg',0.82)
   };
   image.src=String(reader.result)
  };
  reader.readAsDataURL(file)
 })
}
function technicalBlobDataUrl(blob){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Unable to prepare the demo evidence.'));reader.readAsDataURL(blob)})
}
async function uploadTechnicalAsset(blob,category){
 const extension=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[blob.type];
 if(!extension)throw Error('Unsupported image type for technical evidence.');
 if(isDemo)return {demoData:await technicalBlobDataUrl(blob),fileName:`${category}.${extension}`,uploadedAt:stamp(),uploadedBy:uid()};
 if(!fb.storage||!fb.storageApi)throw Error('Secure file storage is not available. Contact your workspace administrator.');
 const suffix=window.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`,path=`tenants/${tenantId()}/installations/${technicalProjectId}/technical/${category}-${suffix}.${extension}`;
 const storageRef=fb.storageApi.ref(fb.storage,path);
 await fb.storageApi.uploadBytes(storageRef,blob,{contentType:blob.type,customMetadata:{tenantId:tenantId(),projectId:technicalProjectId,uploadedBy:uid(),category}});
 return {storagePath:path,fileName:`${category}.${extension}`,uploadedAt:stamp(),uploadedBy:uid()}
}
async function loadTechnicalPhotoPreviews(photos){
 window.__technicalPhotoUrls=window.__technicalPhotoUrls||{};
 for(const photo of photos){
  if(!photo?.storagePath||window.__technicalPhotoUrls[photo.storagePath])continue;
  try{
   const url=await fb.storageApi.getDownloadURL(fb.storageApi.ref(fb.storage,photo.storagePath));
   window.__technicalPhotoUrls[photo.storagePath]=url;
   const index=Object.entries(technicalDraft?.photos||{}).find(([,item])=>item.storagePath===photo.storagePath)?.[0],image=$(`[data-technical-photo-preview="${index}"]`);
   if(image)image.src=url
  }catch(error){console.warn('Unable to load private installation photo preview',error)}
 }
}
function stopTechnicalCamera(){
 if(technicalCameraTimer){clearInterval(technicalCameraTimer);technicalCameraTimer=null}
 if(technicalCameraStream){technicalCameraStream.getTracks().forEach(track=>track.stop());technicalCameraStream=null}
}
async function startTechnicalCamera(){
 if(technicalRecordLocked()){toast('Submitted installation records are read-only.',true);return}
 stopTechnicalCamera();
 if(!navigator.mediaDevices?.getUserMedia||!('BarcodeDetector'in window)){toast('QR camera scanning is not supported in this browser. Enter the module serial manually.',true);return}
 try{
  const video=$('#technical-camera');if(!video)throw Error('The scanner is no longer open.');
  technicalCameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  video.srcObject=technicalCameraStream;await video.play();
  const detector=new BarcodeDetector({formats:['qr_code']});
  technicalCameraTimer=setInterval(async()=>{
   if(!video.isConnected||video.readyState<2)return;
   try{const [result]=await detector.detect(video);if(result?.rawValue){const input=$('[data-technical-field="panelSerialInput"]');if(input){input.value=result.rawValue.trim();stopTechnicalCamera();input.focus();toast('QR code detected. Confirm and add the serial.')}}}catch(error){console.warn('Unable to read a module QR code',error)}
  },800)
 }catch(error){stopTechnicalCamera();toast(error.message||'Unable to open the camera. Enter the module serial manually.',true)}
}
function setTechnicalField(control){
 if(!technicalDraft||technicalDraft.status==='APPROVED'||technicalDraft.status==='AWAITING_REVIEW')return;
 const key=control.dataset.technicalField,value=control.type==='checkbox'?control.checked:control.value;
 if(key.startsWith('equipment:'))technicalDraft.equipmentChecks[key.slice(10)]=value;
 else if(key.startsWith('quality:'))technicalDraft.qualityChecks[key.slice(8)]=value;
 else technicalDraft.fields[key]=value;
 if(technicalStep<7)technicalDraft.completedSteps=technicalDraft.completedSteps.filter(index=>index!==technicalStep);
 if(technicalDraft.status==='CHANGES_REQUESTED')technicalDraft.status='DRAFT';
}
function displayTechnicalErrors(errors){
 const message=$('#technical-validation');if(!message)return;
 message.className=errors.length?'technical-validation error-text':'technical-validation';
 message.textContent=errors.join(' ')
}
function syncTechnicalStepFields(){
 document.querySelectorAll('#page-content [data-technical-field]:not([readonly]):not(:disabled)').forEach(setTechnicalField)
}
async function addTechnicalPanel(){
 if(technicalRecordLocked())throw Error('Submitted installation records are read-only.');
 const input=$('[data-technical-field="panelSerialInput"]'),serial=String(input?.value||'').trim().toUpperCase(),project=technicalProject(),serials=technicalDraft.panelSerials;
 if(!serial){toast('Enter or scan a module serial number.',true);return}
 if(serials.some(value=>String(value).trim().toUpperCase()===serial)){toast('This module serial is already registered on the project.',true);return}
 const expected=technicalPanelCount(project);if(expected&&serials.length>=expected){toast('The registered module quantity already matches the approved BOM.',true);return}
 if(!isDemo){
  const duplicate=(db.technicalInstallations||[]).some(record=>record.projectId!==project.id&&record.tenantId===tenantId()&&(record.panelSerials||[]).some(value=>String(value).trim().toUpperCase()===serial));
  if(duplicate)throw Error('This module serial is already registered to another project in this workspace.');
 }
 technicalDraft.panelSerials=[...serials,serial];technicalDraft.completedSteps=technicalDraft.completedSteps.filter(index=>index!==1);
 if(input)input.value='';
 render()
}
function technicalAdvance(){
 syncTechnicalStepFields();
 const project=technicalProject(),errors=validateTechnicalStep(technicalStep,technicalDraft,technicalValidationOptions(project));
 if(errors.length){displayTechnicalErrors(errors);return}
 if(technicalStep<7&&!technicalDraft.completedSteps.includes(technicalStep))technicalDraft.completedSteps=[...technicalDraft.completedSteps,technicalStep];
 stopTechnicalCamera();
 saveTechnicalRecord().then(()=>{
  if(technicalStep<7){technicalStep++;render()}
  else toast('Draft saved. Review the submission readiness before sending for approval.')
 }).catch(error=>toast(error.message||'Unable to save the installation draft.',true))
}
async function submitTechnicalRecord(){
 const project=technicalProject();
 try{
  syncTechnicalStepFields();
  if(!technicalUserCanEdit(project))throw Error('You no longer have permission to submit this project.');
  const submitted=submitTechnicalInstallation(technicalDraft,uid(),currentUser.name||'Team member',stamp(),technicalValidationOptions(project));
  const previousStatus=technicalDraft.status;technicalDraft=submitted;
  if(isDemo){
   technicalDraft={...technicalDraft,tenantId:tenantId(),assignedTo:project.assignedTo||'',version:Number(technicalDraft.version||0)+1,updatedAt:stamp()};
   const index=db.technicalInstallations.findIndex(item=>item.projectId===project.id);
   if(index>=0)db.technicalInstallations[index]=technicalDraft;else db.technicalInstallations.unshift(technicalDraft);
   saveDemo()
  }else{
   const {doc,runTransaction}=fb.api,recordRef=doc(fb.store,'technicalInstallations',project.id),projectRef=doc(fb.store,'installations',project.id),expectedVersion=Number(technicalDraft.version||0);
   const submittedRecord={...technicalDraft,tenantId:tenantId(),assignedTo:project.assignedTo||'',version:expectedVersion+1,updatedAt:stamp()};
   await runTransaction(fb.store,async transaction=>{
    const [recordSnapshot,projectSnapshot]=await Promise.all([transaction.get(recordRef),transaction.get(projectRef)]);
    if(!recordSnapshot.exists()||Number(recordSnapshot.data().version||0)!==expectedVersion)throw Error('This installation record changed in another session. Refresh before submitting.');
    if(!projectSnapshot.exists()||projectSnapshot.data().tenantId!==tenantId()||projectSnapshot.data().assignedTo!==submittedRecord.assignedTo)throw Error('Project assignment changed. Refresh before submitting.');
    transaction.set(recordRef,submittedRecord)
   });
   technicalDraft=submittedRecord;
   const index=(db.technicalInstallations||[]).findIndex(item=>item.projectId===project.id);
   if(index>=0)db.technicalInstallations[index]=submittedRecord;else db.technicalInstallations.unshift(submittedRecord)
  }
  await createHistory({recordType:'project',recordId:project.id,leadId:project.leadId,assignedTo:project.assignedTo,event:previousStatus==='CHANGES_REQUESTED'?'Technical installation resubmitted':'Technical installation submitted',comment:'Submitted for supervisor technical approval.'});
  technicalDraft=db.technicalInstallations.find(item=>item.projectId===project.id)||technicalDraft;
  stopTechnicalCamera();toast('Technical installation submitted for supervisor review.');render()
 }catch(error){displayTechnicalErrors([error.message||'Unable to submit the technical installation.'])}
}
function openTechnicalReview(){
 if(!technicalDraft||technicalDraft.status!=='AWAITING_REVIEW'||!elevated()||!technicalUserCanEdit(technicalProject())){toast('Only an authorized manager can review a submitted installation.',true);return}
 openModal('Review technical installation','Approval records the technical sign-off against the project. Request changes with a clear corrective action.',`${select('decision','Review decision',[{id:'APPROVE',name:'Approve technical installation'},{id:'REQUEST_CHANGES',name:'Request corrective changes'}],'APPROVE')}${textarea('reason','Review notes / required changes','')}`,async values=>{
  const project=technicalProject(),decision={action:values.decision,reason:values.reason},reviewed=reviewTechnicalInstallation(technicalDraft,decision,{id:uid(),name:currentUser.name||'Manager',role:currentUser.role},stamp());
  const expectedVersion=Number(technicalDraft.version||0),record={...reviewed,tenantId:tenantId(),assignedTo:project.assignedTo||'',version:expectedVersion+1,updatedAt:stamp()};
  if(isDemo){const index=db.technicalInstallations.findIndex(item=>item.projectId===project.id);if(index<0||Number(db.technicalInstallations[index].version||0)!==expectedVersion)throw Error('This installation record changed. Refresh and review again.');db.technicalInstallations[index]=record;saveDemo()}
  else{
   const {doc,runTransaction}=fb.api,recordRef=doc(fb.store,'technicalInstallations',project.id),projectRef=doc(fb.store,'installations',project.id);
   await runTransaction(fb.store,async transaction=>{
    const [snapshot,projectSnapshot]=await Promise.all([transaction.get(recordRef),transaction.get(projectRef)]);
    if(!snapshot.exists()||Number(snapshot.data().version||0)!==expectedVersion)throw Error('This installation record changed. Refresh and review again.');
    if(!projectSnapshot.exists()||projectSnapshot.data().tenantId!==tenantId()||projectSnapshot.data().assignedTo!==record.assignedTo)throw Error('Project assignment changed. Refresh before reviewing.');
    transaction.set(recordRef,record)
   })
  }
  const index=(db.technicalInstallations||[]).findIndex(item=>item.projectId===project.id);if(index>=0)db.technicalInstallations[index]=record;
  if(record.status==='APPROVED'){
   await writeRecord('installations',{technicalSignoff:{approved:true,evidence:`Technical installation ${project.id}, version ${record.version}`,approvedBy:uid(),approvedAt:record.approvedAt},updatedAt:stamp()},project.id)
  }
  await createHistory({recordType:'project',recordId:project.id,leadId:project.leadId,assignedTo:project.assignedTo,event:record.status==='APPROVED'?'Technical installation approved':'Technical changes requested',comment:record.changeRequest||'Technical review complete.'});
  technicalDraft=record;closeModal();toast(record.status==='APPROVED'?'Technical installation approved.':'Corrective changes requested.');render()
 })
}
function invoicePaid(invoice){return (db.payments||[]).filter(payment=>payment.invoiceId===invoice.id&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)),0)}
function nextPaymentAmountForEdit(payment){
 const milestone=(db.paymentMilestones||[]).find(item=>item.id===payment.milestoneId);
 if(milestone){
  const paid=(db.payments||[]).filter(item=>item.milestoneId===milestone.id&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(item.status))).reduce((sum,item)=>sum+num(item.totalAmount??item.amount),0);
  return Math.max(0,num(milestone.amount)-paid)
 }
 if(['advance','booking advance'].includes(String(payment.kind||'').trim().toLowerCase())){
  const order=bookingAdvanceOrderForLead(db.salesOrders||[],payment.leadId,payment.salesOrderId||''),quote=order&&db.quotations.find(item=>item.id===order.quotationId&&normalizeQuotationStatus(item.status)==='Accepted');
  if(order&&quote)return Math.max(0,requiredBookingAdvance(order.contractValue,order.initialDepositPercent)-verifiedBookingAdvance(db.payments,payment.leadId,order.id,quote.id))
 }
 return payment.totalAmount??payment.amount??''
}
function paymentAmountReceivedLabel(payment){
 const order=(db.salesOrders||[]).find(item=>item.id===payment.salesOrderId),amount=paymentAmountReceived(payment,payment.expectedAmount!==undefined);
 if(payment.amountReceivedRecorded===true)return amount>0?money(amount):'—';
 if(!['advance','booking advance'].includes(String(payment.kind||'').trim().toLowerCase())||normalizePaymentStatus(payment.status)!=='Promised')return amount>0?money(amount):'—';
 const expected=order&&requiredBookingAdvance(order.contractValue,order.initialDepositPercent),legacyGeneratedAdvance=order?.status==='Advance Pending'&&!payment.referenceNo&&!payment.supportingDocument&&expected>0&&Math.abs(amount-expected)<0.005,received=paymentAmountReceived(payment,legacyGeneratedAdvance);
 return received>0?money(received):'—'
}
function invoiceCredits(invoice){return (db.creditNotes||[]).filter(note=>note.invoiceId===invoice.id&&note.status==='Issued').reduce((sum,note)=>sum+num(note.totalAmount),0)}
function invoiceStatus(invoice){return getInvoiceStatus({...invoice,totalAmount:Math.max(0,num(invoice.totalAmount)-invoiceCredits(invoice))},db.payments,today())}
function invoiceOutstanding(invoice){return Math.max(0,num(invoice.totalAmount)-invoiceCredits(invoice)-invoicePaid(invoice))}
function orderedConfirmedPayments(payments){
 return payments.filter(payment=>['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).slice().sort((a,b)=>`${a.paymentDate||''}|${a.verifiedAt||a.createdAt||a.updatedAt||''}|${a.id||''}`.localeCompare(`${b.paymentDate||''}|${b.verifiedAt||b.createdAt||b.updatedAt||''}|${b.id||''}`))
}
function paidThroughReceipt(receipt,invoice){
 const payments=orderedConfirmedPayments(invoice?(db.payments||[]).filter(payment=>payment.invoiceId===invoice.id):verifiedPaymentsForLead(receipt.leadId)),receiptIndex=payments.findIndex(payment=>payment.id===receipt.paymentId),paymentsThroughReceipt=receiptIndex<0?payments:payments.slice(0,receiptIndex+1);
 return paymentsThroughReceipt.reduce((sum,payment)=>sum+num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)),0)
}
function nextInvoiceReceiptNumber(invoice){
 const reference=invoice.invoiceNo||invoice.id,prefix=`${reference}-R`,receipts=(db.paymentReceipts||[]).filter(receipt=>receipt.invoiceId===invoice.id||receipt.invoiceNo===invoice.invoiceNo&&receipt.leadId===invoice.leadId),lastSequence=receipts.reduce((last,receipt)=>{const value=String(receipt.receiptNo||'');if(!value.startsWith(prefix))return last;const sequence=Number(value.slice(prefix.length));return Number.isInteger(sequence)?Math.max(last,sequence):last},0),sequence=Math.max(receipts.length,lastSequence)+1;
 return `${prefix}${String(sequence).padStart(2,'0')}`
}
function canManageFinance(){return businessManager()||salesManager()}
async function ensureProjectPaymentMilestones(leadId,projectId){
 const lead=leadOf(leadId),contract=contractValueForLead(leadId);if(!planHasFeature('payments')||!elevated()||!lead||contract<=0||db.paymentMilestones.some(item=>item.projectId===projectId))return;
 const settings=db.invoiceSettings||defaultInvoiceSettings(),quote=db.quotations.filter(item=>item.leadId===leadId&&['Accepted','Converted to Project'].includes(normalizeQuotationStatus(item.status))).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''))[0],milestones=quote?.paymentPlan?.length?quote.paymentPlan:settings.milestones||DEFAULT_PAYMENT_MILESTONES;
 for(const [index,milestone] of milestones.entries()){
  const record={projectId,leadId,assignedTo:lead.assignedTo,name:milestone.name,trigger:milestone.trigger||milestone.name,percent:num(milestone.percent),amount:num(milestone.amount)||Math.round(contract*num(milestone.percent))/100,status:'Pending',sequence:index+1,createdAt:stamp(),createdBy:uid()};
  await writeRecord('paymentMilestones',record)
 }
}
function renderInvoices(){
 const allInvoices=visible(db.invoices||[]),rows=matching(allInvoices,invoice=>[leadOf(invoice.leadId)?.customerName,invoice.invoiceNo,invoice.invoiceType,invoiceStatus(invoice)].join(' '));
 const issued=allInvoices.filter(invoice=>!['Draft','Cancelled'].includes(invoiceStatus(invoice))),overdue=issued.filter(invoice=>invoiceStatus(invoice)==='Overdue');
 const totalInvoiced=issued.reduce((sum,invoice)=>sum+num(invoice.totalAmount),0),collected=visible(db.payments||[]).filter(payment=>['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??payment.amount),0),outstanding=issued.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0),overdueAmount=overdue.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0);
 const settings=db.invoiceSettings||defaultInvoiceSettings();
 return `<div class="stat-grid">${displayCard('Total invoiced',money(totalInvoiced),'Issued documents','₹','blue')}${displayCard('Payments received',money(collected),'Confirmed receipts','₹','green')}${displayCard('Outstanding',money(outstanding),'Issued invoices, net of credits','◷','orange')}${displayCard('Overdue',money(overdueAmount),'Past due date','!','violet')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Invoices and payment requests</div><div class="panel-subtitle">A tax invoice is independent of payment-stage requests. Issued tax invoices cannot be edited.</div></div><div class="head-actions">${canManageFinance()?'<button class="btn subtle" type="button" data-invoice-settings>Company invoice settings</button><button class="btn subtle" type="button" data-credit-note>+ Credit note</button>':''}${filterBar('Search customer or invoice...',['Draft','Issued','Partially Paid','Paid','Overdue','Cancelled'])}</div></div>${table(['Invoice','Customer / project','Type','Invoice total','Paid','Balance','Due date','Status','Actions'],rows.map(invoice=>{const status=invoiceStatus(invoice),balance=invoiceOutstanding(invoice),lead=leadOf(invoice.leadId);return `<tr><td><strong>${esc(invoice.invoiceNo||'Draft')}</strong><small>${dateLabel(invoice.issueDate||invoice.createdAt?.slice(0,10))}</small></td><td><strong>${esc(lead?.customerName||'—')}</strong><small>${esc(invoice.projectId?db.installations.find(project=>project.id===invoice.projectId)?.id||'Project':'')}</small></td><td>${esc(invoice.invoiceType)}</td><td>${money(invoice.totalAmount)}</td><td>${money(invoicePaid(invoice))}</td><td><strong>${money(balance)}</strong></td><td>${dateLabel(invoice.dueDate)}</td><td>${tag(status)}</td><td><button class="cell-action" data-finance-action="print-invoice" data-id="${esc(invoice.id)}">PDF</button>${invoice.invoiceNo?`<button class="cell-action" data-finance-action="share-email" data-id="${esc(invoice.id)}">Email</button><button class="cell-action" data-finance-action="share-whatsapp" data-id="${esc(invoice.id)}">WhatsApp</button>`:''}${canManageFinance()&&status==='Draft'?`<button class="cell-action" data-finance-action="edit-invoice" data-id="${esc(invoice.id)}">Edit</button><button class="cell-action" data-finance-action="issue-invoice" data-id="${esc(invoice.id)}">Issue</button><button class="cell-action" data-finance-action="cancel-invoice" data-id="${esc(invoice.id)}">Cancel</button>`:''}${canManageFinance()&&['Issued','Partially Paid','Overdue'].includes(status)?`<button class="cell-action" data-finance-action="remind" data-id="${esc(invoice.id)}">Remind</button><button class="cell-action" data-finance-action="credit-note" data-id="${esc(invoice.id)}">Credit note</button>`:''}</td></tr>`}).join(''))}</div><div class="panel"><div class="panel-head"><div><div class="panel-title">Company billing setup</div><div class="panel-subtitle">${esc(settings.gstin||'GSTIN not configured')} · ${esc(settings.bankName||'Bank details not configured')}</div></div>${canManageFinance()?'<button class="btn subtle" type="button" data-invoice-settings>Configure</button>':''}</div><div class="info-note">Configure numbering, GSTIN, company address, bank details, payment terms and default project payment milestones. PDF uses the existing company logo. Email/WhatsApp opens a prefilled message; delivery must be completed in your mail or WhatsApp app.</div></div>`;
}
function renderPayments(){
 const allPayments=(visible(db.payments)||[]).map(payment=>{const status=normalizePaymentStatus(payment.status),order=(db.salesOrders||[]).find(item=>item.id===payment.salesOrderId);return {...payment,status,displayStatus:payment.kind==='Booking Advance'&&status==='Promised'&&order?.status==='Advance Pending'?'Advance Pending':status}}),rows=matching(allPayments,payment=>[leadOf(payment.leadId)?.customerName,payment.kind,payment.displayStatus,payment.paymentMode,payment.referenceNo].join(' '));
 const verified=allPayments.filter(payment=>payment.status==='Verified').reduce((sum,payment)=>sum+num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount||0)),0),promised=allPayments.filter(payment=>payment.status==='Promised').reduce((sum,payment)=>sum+num(payment.expectedAmount??payment.totalAmount??num(payment.amount)+num(payment.gstAmount||0)),0),expected=(visible(db.invoices||[])).filter(invoice=>['Issued','Partially Paid','Overdue'].includes(invoiceStatus(invoice))).reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0),milestones=matching(visible(db.paymentMilestones||[]),item=>[leadOf(item.leadId)?.customerName,item.name,item.status].join(' '));
 return `<div class="stat-grid">${displayCard('Payments received',money(verified),'Confirmed receipts','₹','green')}${displayCard('Expected collections',money(expected),'Outstanding issued invoices','◷','orange')}${displayCard('Promised payments',money(promised),'Awaiting confirmation','▣','violet')}${displayCard('Recorded payments',String(rows.length),'All payment modes','✓','blue')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Payments</div><div class="panel-subtitle">Confirm payments to recalculate invoice balances and produce receipts.</div></div>${filterBar('Search customer, method or reference...',['Advance Pending','Promised','Verified','Cancelled'])}</div>${table(['Customer','Invoice / milestone','Amount received','Mode / reference','Payment date','Verified by','Status','Actions'],rows.map(payment=>{const displayedAmount=paymentAmountReceivedLabel(payment);return `<tr><td><strong>${esc(leadOf(payment.leadId)?.customerName||'—')}</strong></td><td>${esc(payment.invoiceNo||payment.kind||'Payment')}<small>${esc(payment.invoiceId?db.invoices.find(invoice=>invoice.id===payment.invoiceId)?.invoiceNo||'Invoice':payment.referenceNo||'')}</small></td><td><strong>${displayedAmount}</strong></td><td>${esc(payment.paymentMode||'—')}<small>${esc(payment.referenceNo||'')}</small></td><td>${dateLabel(payment.paymentDate||payment.dueDate)}</td><td>${esc(payment.verifiedBy?personOf(payment.verifiedBy):'—')}</td><td>${tag(payment.displayStatus)}</td><td>${payment.receiptId?`<button class="cell-action" data-finance-action="print-receipt" data-id="${esc(payment.receiptId)}">Receipt</button>`:''}${payment.status==='Promised'?`<button class="cell-action" data-act="edit-payment" data-id="${esc(payment.id)}">Confirm / edit</button>`:''}</td></tr>`}).join(''))}<p class="privacy">Only confirmed payments count toward invoice balances and project release/completion checks. Bank/payment gateway confirmation must be verified by an authorized manager.</p></div><div class="panel"><div class="panel-head"><div><div class="panel-title">Project payment milestones</div><div class="panel-subtitle">Company-configured percentages apply to newly created projects.</div></div></div>${table(['Customer / project','Milestone','Trigger','Contract share','Paid','Balance','Status','Action'],milestones.map(item=>{const paid=db.payments.filter(payment=>payment.milestoneId===item.id&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??payment.amount),0),balance=Math.max(0,num(item.amount)-paid);return `<tr><td><strong>${esc(leadOf(item.leadId)?.customerName||'—')}</strong><small>${esc(item.projectId||'')}</small></td><td>${esc(item.name)} · ${num(item.percent)}%</td><td>${esc(item.trigger)}</td><td>${money(item.amount)}</td><td>${money(paid)}</td><td>${money(balance)}</td><td>${tag(balance===0?'Paid':paid?'Partially Paid':'Pending')}</td><td>${balance>0?`<button class="cell-action" data-milestone-payment="${esc(item.id)}">Record payment</button>`:'—'}</td></tr>`}).join(''))}</div>`;
}
function featureRows(col,kind,heading,subheading,columns,searchOf){
 const rows=matching(visible(db[col]),item=>[leadOf(item.leadId)?.customerName||'',searchOf(item),personOf(item.assignedTo)].join(' '));
 return `<div class="panel"><div class="table-top"><div><div class="panel-title">${heading} <span class="muted-small">(${rows.length})</span></div><div class="panel-subtitle">${subheading}</div></div>${filterBar('Search records...',col==='inventory'?[]:statusOptions(col))}</div>${table([...columns.map(c=>c.label),'Action'],rows.map(item=>`<tr>${columns.map(c=>`<td>${c.render?c.render(item):esc(item[c.key]||'—')}</td>`).join('')}<td>${kind==='inventory'?`<button class="cell-action" data-stock-item="${esc(item.id)}">Issue / receive</button>`:''}<button class="cell-action" data-act="edit-${kind}" data-id="${esc(item.id)}">Update</button></td></tr>`).join(''))}</div>`;
}
function renderSubsidyPortfolio(){
 const claims=visible(db.subsidyClaims||[]).map(claim=>({...claim,status:deriveSubsidyStatus(claim,db.subsidyReceipts||[])})),rows=matching(claims,claim=>[leadOf(claim.leadId)?.customerName||'',claim.schemeCode,claim.status,claim.eligibilityStatus].join(' '));
 const summarize=claim=>summarizeSubsidyClaim(claim,db.subsidyReceipts||[]);
 const active=claims.filter(claim=>!['CREDITED','REJECTED','CANCELLED','NOT_APPLICABLE'].includes(deriveSubsidyStatus(claim,db.subsidyReceipts||[])));
 const approvedUnpaid=claims.filter(claim=>deriveSubsidyStatus(claim,db.subsidyReceipts||[])==='APPROVED');
 const partial=claims.filter(claim=>deriveSubsidyStatus(claim,db.subsidyReceipts||[])==='PARTIALLY_CREDITED');
 const credited=claims.filter(claim=>deriveSubsidyStatus(claim,db.subsidyReceipts||[])==='CREDITED');
 return `<div class="stat-grid">${displayCard('Active claims',String(active.length),'Separate subsidy claims','▤','blue')}${displayCard('Approved, unpaid',String(approvedUnpaid.length),'Awaiting first receipt','◷','orange')}${displayCard('Partial receipts',String(partial.length),'Open approved balances','!','violet')}${displayCard('Fully credited',String(credited.length),'Confirmed receipt evidence','✓','green')}</div><div class="panel"><div class="table-top"><div><div class="panel-title">Subsidy claims</div><div class="panel-subtitle">Manual eligibility and claim tracking. Values are not invoice credits or promises of approval.</div></div>${filterBar('Search customer, scheme or status...',SUBSIDY_CLAIM_STATUSES,'All statuses')}</div>${table(['Project / customer','Scheme','Eligibility','Expected (estimate)','Approved','Received','Outstanding','Status','Action'],rows.map(claim=>{const amount=summarize(claim),status=deriveSubsidyStatus(claim,db.subsidyReceipts||[]);return `<tr><td><strong>${esc(leadOf(claim.leadId)?.customerName||'—')}</strong><small>${esc(claim.projectId||'')}</small></td><td>${esc(claim.schemeCode)}</td><td>${esc(claim.eligibilityStatus)}</td><td>${claim.expectedAmount==null?'—':money(claim.expectedAmount)}</td><td>${claim.approvedAmount==null?'—':money(claim.approvedAmount)}</td><td>${money(amount.receivedAmount)}</td><td>${amount.outstandingAmount==null?'Unknown':money(amount.outstandingAmount)}${amount.overpayment?' · Review overpayment':''}</td><td>${tag(status)}</td><td><button class="cell-action" data-open-subsidy-claim="${esc(claim.projectId)}">Project claims</button></td></tr>`}).join(''))}<p class="privacy">Restricted evidence is not exposed here; bank account details are not stored in claim or receipt records. Subsidy balances never change invoices, customer payments or vendor revenue.</p></div>`;
}
function statusOptions(col){return ({surveys:SURVEY_STAGES,subsidies:SUBSIDY_STAGES,loans:LOAN_STAGES,amcs:['Active','Expired','Cancelled'],serviceTickets:TICKET_STATUSES})[col]||[]}
function panelsRequiredForProduct(product){const solarCapacityKw=num(product.solarCapacityKw),panelCapacityWp=num(product.panelCapacityWp);return solarCapacityKw>0&&panelCapacityWp>0?Math.ceil(solarCapacityKw*1000/panelCapacityWp):null}
function renderFeaturePage(page){
 if(page==='surveys'){
  const rows=visible(db.surveys),pending=rows.filter(x=>x.status!=='Completed').length;
 }
 if(page==='subsidies'){
  const rows=visible(db.subsidies),stuck=rows.filter(x=>!['Disbursed','Rejected'].includes(x.status)&&x.applicationDate&&Math.floor((Date.now()-new Date(x.applicationDate+'T00:00:00').getTime())/86400000)>45).length;
  return `<div class="stat-grid">${displayCard('Applications',String(rows.length),'PM Surya Ghar records','▤','blue')}${displayCard('Stuck over 45 days',String(stuck),'Needs a follow-up','!','orange')}${displayCard('Approved',String(rows.filter(x=>x.status==='Approved').length),'Awaiting disbursement','✓','violet')}${displayCard('Disbursed',money(rows.filter(x=>x.status==='Disbursed').reduce((sum,x)=>sum+num(x.amount),0)),'Recorded subsidy paid','₹','green')}</div>${featureRows('subsidies','subsidy','Subsidy applications','Registration, document submission, approval and disbursement',['Customer','Application','Applied','Capacity','Amount','Status'].map((h,i)=>({label:h,key:['leadId','applicationNo','applicationDate','capacityKw','amount','status'][i],render:i===0?x=>esc(leadOf(x.leadId)?.customerName||'—'):i===2?x=>dateLabel(x.applicationDate):i===3?x=>fmtKw(x.capacityKw):i===4?x=>money(x.amount):null})),x=>[x.applicationNo,x.status,x.notes].join(' '))}`;
 }
 if(page==='loans'){
  const rows=visible(db.loans);
  return `<div class="stat-grid">${displayCard('Loan applications',String(rows.length),'Linked solar projects','▤','blue')}${displayCard('Under review',String(rows.filter(x=>['Application','Submitted','Under Review'].includes(x.status)).length),'Awaiting lender decision','◷','orange')}${displayCard('Sanctioned',String(rows.filter(x=>x.status==='Sanctioned').length),'Ready for disbursement','✓','violet')}${displayCard('Disbursed',money(rows.filter(x=>x.status==='Disbursed').reduce((sum,x)=>sum+num(x.amount),0)),'Recorded loan amount','₹','green')}</div>${featureRows('loans','loan','Solar project financing','Track lender decisions and disbursement',['Customer','Bank / lender','Application','Amount','Applied','Status'].map((h,i)=>({label:h,key:['leadId','bank','applicationNo','amount','appliedOn','status'][i],render:i===0?x=>esc(leadOf(x.leadId)?.customerName||'—'):i===3?x=>money(x.amount):i===4?x=>dateLabel(x.appliedOn):null})),x=>[x.bank,x.applicationNo,x.status,x.notes].join(' '))}`;
 }
 if(page==='inventory'){
  const rows=db.inventory,low=rows.filter(x=>num(x.quantity)<=num(x.lowStockAt)).length;
  const movementRows=visible(db.stockMovements).slice().sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
  const productColumns=[
   {label:'Index',key:'index',render:item=>String(rows.indexOf(item)+1)},
   {label:'Product',key:'name'},
   {label:'Category',key:'category'},
   {label:'Brand',key:'brand'},
   {label:'UOM',key:'unit'},
   {label:'Quantity',key:'quantityPerSystem',render:item=>num(item.quantityPerSystem)>0?String(num(item.quantityPerSystem)):'—'},
   {label:'Price Slabs',key:'priceSlabs',render:item=>Array.isArray(item.priceSlabs)&&item.priceSlabs.length
    ?esc(item.priceSlabs.map(slab=>`${slab.minimumQuantity}-${slab.maximumQuantity}: ₹${slab.pricePerKw}/kW`).join('; '))
    :'—'},
   {label:'Panel capacity',key:'panelCapacityWp',render:item=>num(item.panelCapacityWp)>0?`${num(item.panelCapacityWp)} Wp`:'—'},
   {label:'Panel classification',key:'panelClassification',render:item=>item.panelClassification||'—'},
   {label:'Default Unit rate',key:'unitRate',render:item=>money(item.unitRate)},
   {label:'Stock',key:'quantity',render:item=>`${num(item.quantity)} ${esc(item.unit||'units')}`},
  ];
  return `<div class="stat-grid">${displayCard('Catalog items',String(rows.length),'Products and BOS','▤','blue')}${displayCard('Low stock',String(low),'At or below reorder level','!','orange')}${displayCard('Stock value',money(rows.reduce((sum,x)=>sum+num(x.quantity)*num(x.unitRate),0)),'Indicative value before GST','₹','green')}${displayCard('Product types',String(new Set(rows.map(x=>x.category)).size),'Panels, inverters and BOS','⌂','violet')}</div>${canManageInventory()?'<div class="panel-head"><div class="info-note">Quantity is the default amount per system; Stock is on-hand inventory. Panel and structure price slabs use minimum/maximum quantity and price per kW.</div></div>':''}${featureRows('inventory','inventory','Product catalog & stock','Spreadsheet product list, default rates and stock',productColumns,x=>[x.name,x.category,x.brand,x.unit,x.quantityPerSystem,x.panelCapacityWp,x.panelClassification].join(' '))}<div class="panel"><div class="panel-head"><div><div class="panel-title">Stock movements</div><div class="panel-subtitle">Materials received or issued to projects</div></div></div>${table(['Product','Movement','Quantity','Project','Date'],movementRows.map(x=>`<tr><td>${esc(x.productName)}</td><td>${tag(x.direction==='issue'?'Issued':'Received')}</td><td>${num(x.quantity)} ${esc(x.unit||'units')}</td><td>${esc(leadOf(x.leadId)?.customerName||'—')}</td><td>${dateLabel(x.movementDate)}</td></tr>`).join(''))}</div>`;
 }
 if(page==='afterSales'){
  const expiring=visible(db.amcs).filter(x=>x.status==='Active'&&x.expiryDate&&x.expiryDate<=isoOffset(30)).length,open=visible(db.serviceTickets).filter(x=>!['Resolved','Closed'].includes(x.status)).length;
  return `<div class="stat-grid">${displayCard('Active AMCs',String(visible(db.amcs).filter(x=>x.status==='Active').length),'Service contracts','▤','blue')}${displayCard('Renewals in 30 days',String(expiring),'Contact customers','◷','orange')}${displayCard('Open service tickets',String(open),'Needs service follow-up','!','violet')}${displayCard('Resolved tickets',String(visible(db.serviceTickets).filter(x=>x.status==='Resolved'||x.status==='Closed').length),'Completed service work','✓','green')}</div><div class="panel-head"><div><div class="panel-title">AMC contracts</div><div class="panel-subtitle">Track coverage and renewal dates</div></div><button class="btn subtle" data-act="new-amc">+ Add AMC</button></div>${featureRows('amcs','amc','AMC contracts','Contracts linked to installed solar projects',['Customer','Contract','Coverage','Expires','Value','Status'].map((h,i)=>({label:h,key:['leadId','contractNo','scope','expiryDate','annualValue','status'][i],render:i===0?x=>esc(leadOf(x.leadId)?.customerName||'—'):i===3?x=>dateLabel(x.expiryDate):i===4?x=>money(x.annualValue):undefined})),x=>[x.contractNo,x.scope,x.status].join(' '))}<div class="panel-head"><div><div class="panel-title">Service tickets</div><div class="panel-subtitle">Inverter, panel, wiring and net-meter complaints</div></div><button class="btn subtle" data-act="new-serviceTicket">+ Add ticket</button></div>${featureRows('serviceTickets','serviceTicket','Service tickets','Track faults, customer issues and resolution',['Ticket','Customer','Issue','Opened','Due','Status'].map((h,i)=>({label:h,key:['ticketNo','leadId','ticketType','openedOn','dueDate','status'][i],render:i===1?x=>esc(leadOf(x.leadId)?.customerName||'—'):i===3?x=>dateLabel(x.openedOn):i===4?x=>dateLabel(x.dueDate):undefined})),x=>[x.ticketNo,x.ticketType,x.notes,x.status].join(' '))}`;
 }
 return empty();
}
function renderReports(){
 const leads=visible(db.leads),payments=visible(db.payments),quotes=visible(db.quotations),invoices=visible(db.invoices||[]),sourceMap=new Map();
 for(const lead of leads){const value=sourceMap.get(lead.source)||{count:0,won:0};value.count++;if(lead.stage==='Won')value.won++;sourceMap.set(lead.source||'Other',value)}
 const received=payments.filter(x=>['Verified','Received'].includes(normalizeLeadStage(x.status))).reduce((sum,x)=>sum+num(x.amount)+num(x.gstAmount||0),0),outstanding=payments.filter(x=>['Promised','Pending'].includes(normalizeLeadStage(x.status))).reduce((sum,x)=>sum+num(x.amount)+num(x.gstAmount||0),0);
 const sources=[...sourceMap].sort((a,b)=>b[1].count-a[1].count),issued=invoices.filter(invoice=>!['Draft','Cancelled'].includes(invoiceStatus(invoice))),invoiceTotal=issued.reduce((sum,invoice)=>sum+num(invoice.totalAmount),0),invoiceReceived=payments.filter(payment=>['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)),0),invoiceOutstandingTotal=issued.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0),overdueTotal=issued.filter(invoice=>invoiceStatus(invoice)==='Overdue').reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0),customerBalances=new Map(),monthly=new Map();
 for(const invoice of issued){const name=leadOf(invoice.leadId)?.customerName||'Unknown customer',balance=customerBalances.get(name)||0;customerBalances.set(name,balance+invoiceOutstanding(invoice))}
 for(const payment of payments.filter(item=>['Verified','Received','Disbursed'].includes(normalizePaymentStatus(item.status)))){const month=String(payment.paymentDate||payment.dueDate||'').slice(0,7)||'Unspecified',entry=monthly.get(month)||{collected:0,gst:0};entry.collected+=num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount));monthly.set(month,entry)}
 for(const invoice of issued){const month=String(invoice.issueDate||'').slice(0,7)||'Unspecified',entry=monthly.get(month)||{collected:0,gst:0};entry.gst+=num(invoice.taxAmount);monthly.set(month,entry)}
 const projects=visible(db.installations),customerRows=[...customerBalances].sort((a,b)=>b[1]-a[1]),monthlyRows=[...monthly].sort((a,b)=>b[0].localeCompare(a[0]));
 return `<div class="stat-grid">${displayCard('Lead conversion',leads.length?`${Math.round(leads.filter(x=>x.stage==='Won').length/leads.length*100)}%`:'0%','Won leads / total leads','✓','green')}${displayCard('Quoted value',money(quotes.reduce((sum,x)=>sum+num(x.price),0)),'Including recorded GST','₹','blue')}${displayCard('Invoiced',money(invoiceTotal),'Issued invoices','₹','violet')}${displayCard('Outstanding',money(invoiceOutstandingTotal),'Net of credit notes','◷','orange')}</div><div class="stat-grid">${displayCard('Payments received',money(invoiceReceived||received),'Confirmed transactions','₹','green')}${displayCard('Overdue',money(overdueTotal),'Past-due invoices','!','orange')}${displayCard('Expected collections',money(invoiceOutstandingTotal),'Outstanding invoices','◷','blue')}${displayCard('Promised collection',money(outstanding),'Unconfirmed legacy payments','▣','violet')}</div><div class="panel"><div class="panel-head"><div><div class="panel-title">Financial exports</div><div class="panel-subtitle">CSV opens in Excel. Print / Save as PDF uses your browser print dialog.</div></div><div class="head-actions"><button class="btn subtle" data-finance-export>↓ Export finance CSV</button><button class="btn subtle" data-finance-print>Print / PDF</button><button class="btn subtle" data-report-export>↓ Sales report CSV</button></div></div></div><div class="panel"><div class="panel-head"><div><div class="panel-title">Customer-wise outstanding</div><div class="panel-subtitle">Issued invoice balances after confirmed payments and credit notes</div></div></div>${table(['Customer','Outstanding'],customerRows.map(([name,balance])=>`<tr><td>${esc(name)}</td><td><strong>${money(balance)}</strong></td></tr>`).join(''))}</div><div class="panel"><div class="panel-head"><div><div class="panel-title">Project payment status</div><div class="panel-subtitle">Project stage and linked outstanding invoice balance</div></div></div>${table(['Customer / project','Project status','Contract value','Invoice balance'],projects.map(project=>{const projectInvoices=issued.filter(invoice=>invoice.projectId===project.id||invoice.leadId===project.leadId),balance=projectInvoices.reduce((sum,invoice)=>sum+invoiceOutstanding(invoice),0),contract=db.salesOrders.find(order=>order.leadId===project.leadId)?.contractValue||contractValueForLead(project.leadId);return `<tr><td>${esc(leadOf(project.leadId)?.customerName||'—')}</td><td>${tag(project.status||'Planning')}</td><td>${money(contract)}</td><td>${money(balance)}</td></tr>`}).join(''))}</div><div class="panel"><div class="panel-head"><div><div class="panel-title">Monthly collections and GST</div><div class="panel-subtitle">Confirmed payment totals and issued-invoice tax totals</div></div></div>${table(['Month','Payments received','Invoice GST'],monthlyRows.map(([month,totals])=>`<tr><td>${esc(month)}</td><td>${money(totals.collected)}</td><td>${money(totals.gst)}</td></tr>`).join(''))}</div><div class="panel"><div class="panel-head"><div><div class="panel-title">Lead source performance</div><div class="panel-subtitle">Enquiries and wins by acquisition source</div></div></div>${table(['Source','Leads','Won','Conversion'],sources.map(([source,data])=>`<tr><td>${esc(source)}</td><td>${data.count}</td><td>${data.won}</td><td>${data.count?Math.round(data.won/data.count*100):0}%</td></tr>`).join(''))}</div><div class="panel"><div class="panel-head"><div><div class="panel-title">Pipeline by stage</div><div class="panel-subtitle">Current lead distribution</div></div></div>${table(['Stage','Leads','Quoted value'],STAGES.map(stage=>{const group=leads.filter(x=>x.stage===stage);return `<tr><td>${tag(stage)}</td><td>${group.length}</td><td>${money(group.reduce((sum,l)=>sum+amountOf(l),0))}</td></tr>`}).join(''))}</div>`;
}
function featureFieldMarkup(field,record){
 const value=record[field.name]??field.default??'';
 if(field.type==='priceSlabs')return inventoryPriceSlabsEditor(record);
 if(field.type==='select')return select(field.name,field.label,field.options,value||field.default||field.options[0],field.required!==false);
 if(field.type==='textarea')return textarea(field.name,field.label,Array.isArray(value)?value.join('\n'):value);
 return input(field.name,field.label,value,field.type||'text',field.required===true,field.extra||'');
}
const FEATURE_FORMS={
 survey:{collection:'surveys',label:'Site survey',lead:true,fields:[{name:'surveyDate',label:'Survey date',type:'date',default:today(),required:true},{name:'status',label:'Survey status',type:'select',options:[...SURVEY_STAGES,'Closed'],default:'Scheduled'},{name:'roofArea',label:'Usable roof area (sq. ft.)',type:'number',extra:'min="0" step="1"'},{name:'shading',label:'Shading',type:'select',options:['None','Light','Moderate','Heavy'],default:'None'},{name:'discom',label:'DISCOM / utility'},{name:'connectionPhase',label:'Connection',type:'select',options:['Single phase','Three phase','Not confirmed'],default:'Not confirmed'},{name:'photoLinks',label:'Site photo links (one URL per line)',type:'textarea'},{name:'notes',label:'Technician notes',type:'textarea'}]},
 subsidy:{collection:'subsidies',label:'Subsidy application',lead:true,fields:[{name:'applicationNo',label:'PM Surya Ghar application number'},{name:'status',label:'Application stage',type:'select',options:SUBSIDY_STAGES,default:'Registration'},{name:'capacityKw',label:'Eligible capacity (kWp)',type:'number',extra:'min="0" step="0.1"'},{name:'amount',label:'Expected subsidy (₹)',type:'number',extra:'min="0" step="1"'},{name:'applicationDate',label:'Registration / application date',type:'date',default:today()},{name:'approvedDate',label:'Approval date',type:'date'},{name:'disbursedDate',label:'Disbursement date',type:'date'},{name:'notes',label:'Documents / next action',type:'textarea'}]},
 loan:{collection:'loans',label:'Solar loan',lead:true,fields:[{name:'bank',label:'Lender / bank',required:true},{name:'applicationNo',label:'Application number'},{name:'amount',label:'Requested amount (₹)',type:'number',extra:'min="0" step="1"'},{name:'status',label:'Loan status',type:'select',options:LOAN_STAGES,default:'Application'},{name:'appliedOn',label:'Application date',type:'date',default:today()},{name:'sanctionedOn',label:'Sanction date',type:'date'},{name:'disbursedOn',label:'Disbursement date',type:'date'},{name:'trancheTrigger',label:'Release trigger / conditions',type:'textarea'},{name:'trancheAmount',label:'Current approved tranche (₹)',type:'number',extra:'min="0" step="1"'},{name:'advanceExceptionApproved',label:'Bank advance-release exception approved?',type:'select',options:['No','Yes'],default:'No'},{name:'notes',label:'Notes',type:'textarea'}]},
 inventory:{collection:'inventory',label:'Catalog product',lead:false,fields:[{name:'name',label:'Product name',required:true},{name:'category',label:'Category',type:'select',options:['Solar Panel','Inverter','Battery','Structure','Balance of System','Service','Other'],default:'Solar Panel'},{name:'brand',label:'Brand'},{name:'unit',label:'UOM',type:'select',options:['piece','set','Nos.','meter','watt','kW','lot'],default:'piece'},{name:'quantityPerSystem',label:'Quantity per system',type:'number',extra:'min="0" step="0.01"'},{name:'priceSlabs',label:'Price slabs',type:'priceSlabs'},{name:'panelCapacityWp',label:'Panel capacity (Wp)',type:'number',extra:'min="0" step="1"'},{name:'panelClassification',label:'Panel classification',type:'select',options:['','DCR','NDCR'],required:false},{name:'unitRate',label:'Default unit rate before GST (₹)',type:'number',extra:'min="0" step="0.01"',required:true},{name:'quantity',label:'Stock',type:'number',extra:'min="0" step="0.01"',required:true},{name:'lowStockAt',label:'Reorder threshold',type:'number',extra:'min="0" step="0.01"'},{name:'gstRate',label:'GST rate (%)',type:'select',options:[String(DEFAULT_GST_RATE)],default:String(DEFAULT_GST_RATE)},{name:'notes',label:'Stock notes',type:'textarea'}]},
 amc:{collection:'amcs',label:'AMC contract',lead:true,fields:[{name:'contractNo',label:'Contract number'},{name:'scope',label:'Coverage / service scope',required:true},{name:'startDate',label:'Start date',type:'date',default:today()},{name:'expiryDate',label:'Expiry date',type:'date',required:true},{name:'annualValue',label:'Annual value (₹)',type:'number',extra:'min="0" step="1"'},{name:'status',label:'Contract status',type:'select',options:['Active','Expired','Cancelled'],default:'Active'},{name:'notes',label:'Renewal / service notes',type:'textarea'}]},
 serviceTicket:{collection:'serviceTickets',label:'Service ticket',lead:true,fields:[{name:'ticketNo',label:'Ticket number'},{name:'ticketType',label:'Issue type',type:'select',options:['Inverter fault','Panel output','Wiring','Net meter','Monitoring','Other'],default:'Inverter fault'},{name:'priority',label:'Priority',type:'select',options:['Normal','High','Urgent'],default:'Normal'},{name:'openedOn',label:'Opened on',type:'date',default:today()},{name:'dueDate',label:'Target resolution',type:'date'},{name:'status',label:'Ticket status',type:'select',options:TICKET_STATUSES,default:'Open'},{name:'notes',label:'Issue and resolution notes',type:'textarea'}]}
};
function openFeatureRecord(kind,existing){
 const config=FEATURE_FORMS[kind];if(!config)return;
 const requiredFeature=kind==='amc'||kind==='serviceTicket'?'afterSales':kind==='survey'?'surveys':kind==='inventory'?'inventory':kind==='subsidy'?'subsidies':'loans';if(!planHasFeature(requiredFeature)){toast(`${workspacePlan().name} does not include ${PAGES[requiredFeature]?.[0]||'this feature'}.`,true);return}
 if(config.lead&&!visible(db.leads).length){toast('Create a lead first.',true);goPage('leads');return}
 if(kind==='inventory'&&!canManageInventory()){toast('Only workspace managers can change shared inventory.',true);return}
 const record=existing||{},fields=`${config.lead?(existing?`<div class="full"><strong>${esc(leadOf(record.leadId)?.customerName||'')}</strong></div>`:formLead()):''}${config.fields.map(field=>featureFieldMarkup(field,record)).join('')}`;
 openModal(existing?`Update ${config.label}`:`Add ${config.label}`,config.lead?'Record details linked to the customer project':'Shared product, rate and stock details',fields,async values=>{
  const data={...values};
  for(const field of config.fields){
   if(field.type==='priceSlabs'){
    try{data[field.name]=JSON.parse(data[field.name]||'[]')}catch{throw Error('Price slabs must contain valid rows.')}
   }else if(field.type==='number'||['gstRate'].includes(field.name))data[field.name]=num(data[field.name]);
  }
  if(kind==='survey')data.photoLinks=String(data.photoLinks||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(config.lead){const leadId=existing?.leadId||values.leadId,lead=leadOf(leadId);if(!lead)throw Error('Select a valid customer lead.');if(terminalLeadStage(lead.stage))throw Error('Terminal Lost or Junk leads cannot have new child activity.');data.leadId=leadId;data.assignedTo=lead.assignedTo}
  else{data.assignedTo=existing?.assignedTo||uid();if(kind==='inventory')data.shared=true}
  if(kind==='loan'){
   data.trancheAmount=num(data.trancheAmount||0);
   if(data.status==='Disbursed'&&(!data.sanctionedOn||num(data.trancheAmount)<=0))throw Error('A disbursed bank tranche requires a sanction date and approved tranche amount.');
   if(data.advanceExceptionApproved==='Yes'&&!businessManager())throw Error('Only the Business Owner can approve a bank advance-release exception.');
   if(data.status==='Disbursed')data.advanceReleaseEvidence=data.trancheTrigger||'';data.advanceApprovedBy=data.advanceExceptionApproved==='Yes'?uid():existing?.advanceApprovedBy||'';data.advanceApprovedAt=data.advanceExceptionApproved==='Yes'?stamp():existing?.advanceApprovedAt||'';
  }
  if(kind==='inventory'){
   if(!Array.isArray(data.priceSlabs))throw Error('Price slabs must be a list.');
   if(data.priceSlabs.length&&!['Solar Panel','Structure'].includes(data.category))throw Error('Price slabs are supported only for solar panels and mounting structures.');
   data.priceSlabs=data.priceSlabs.slice().sort((a,b)=>num(a.minimumQuantity)-num(b.minimumQuantity));
   for(let index=0;index<data.priceSlabs.length;index++){
    const slab=data.priceSlabs[index];
    if(num(slab.minimumQuantity)<=0||num(slab.maximumQuantity)<num(slab.minimumQuantity)||num(slab.pricePerKw)<=0
      ||index&&num(slab.minimumQuantity)<=num(data.priceSlabs[index-1].maximumQuantity))
     throw Error('Price slabs need positive, non-overlapping quantity ranges and a positive price per kW.');
   }
  }
  if(data.quantity<0||data.quantityPerSystem<0||data.amount<0||data.unitRate<0)throw Error('Amounts and quantities must not be negative.');
  data.updatedAt=stamp();if(!existing){data.createdAt=stamp();data.createdBy=uid()}
  const savedId=await writeRecord(config.collection,data,existing?.id);if(kind==='inventory')await syncCatalogFromInventory({...data,id:savedId});
  if(kind==='survey')await syncLeadStatus(data.leadId);
 },existing&&HISTORY_TYPES[config.collection]?{recordType:HISTORY_TYPES[config.collection],recordId:existing.id}:null);
 if(kind==='inventory')bindInventoryPriceSlabEditor($('#modal-root'),Array.isArray(record.priceSlabs)?record.priceSlabs:[])
}
function openCatalogItem(existing){if(!businessManager()){toast('Only the Business Manager can manage the shared product catalog.',true);return}const item=existing||{};openModal(existing?'Update catalog product':'Add catalog product','Enter UOM and quantity per installed system. Stock quantity is managed separately in Inventory.',`${input('name','Product name',item.name||'','text',true)}${input('panelCapacityWp','Panel capacity (Wp)',item.panelCapacityWp??'','number',false,'min="0" step="1"')}${select('panelClassification','Panel classification',['','DCR','NDCR'],item.panelClassification||'',false)}${input('category','Category',item.category||'Solar Panel','text',true)}${input('brand','Brand',item.brand||'','text')}${input('unit','Unit of measure (UOM)',item.unit||'piece','text',true)}${input('quantityPerSystem','Quantity per system',item.quantityPerSystem??'','number',false,'min="0" step="0.01"')}${input('unitRate','Unit rate before GST (₹)',item.unitRate??'','number',true,'min="0" step="0.01"')}${select('gstRate','GST rate (%)',[String(DEFAULT_GST_RATE)],String(DEFAULT_GST_RATE))}`,async values=>{const data={...values,panelCapacityWp:num(values.panelCapacityWp),panelClassification:values.panelClassification||'',quantityPerSystem:num(values.quantityPerSystem),unitRate:num(values.unitRate),gstRate:num(values.gstRate),tenantId:tenantId(),updatedAt:stamp()};if(!existing){data.createdAt=stamp();data.createdBy=uid()}await writeRecord('catalog',data,existing?.id)})}
function openStockMovement(product){
 if(!planHasFeature('stockMovements')){toast(`${workspacePlan().name} does not include stock movements.`,true);return}
 if(!canManageInventory()){toast('Only workspace managers can change shared inventory.',true);return}
 const projects=[{id:'',name:'No linked project'},...visible(db.installations).map(item=>({id:item.leadId,name:`${leadOf(item.leadId)?.customerName||'Project'} · ${item.id}`}))];
 openModal('Record stock movement',`${product.name} · current stock ${num(product.quantity)} ${product.unit||'units'}`,`${select('direction','Movement',['receive','issue'].map(x=>({id:x,name:x==='receive'?'Stock received':'Issue to project'})),'receive')}${input('quantity','Quantity',1,'number',true,'min="0.01" step="0.01"')}${select('leadId','Project (required when issuing)',projects,'',false)}${input('movementDate','Movement date',today(),'date',true)}${textarea('notes','Supplier / issue notes','')}`,async values=>{
  const quantity=num(values.quantity);if(quantity<=0)throw Error('Enter a quantity greater than zero.');
  if(values.direction==='issue'&&!values.leadId)throw Error('Choose a project when issuing material.');
  const project=values.leadId?leadOf(values.leadId):null;if(values.leadId&&!project)throw Error('Select a valid project.');
  const delta=values.direction==='issue'?-quantity:quantity,newQuantity=num(product.quantity)+delta;
  if(newQuantity<0)throw Error('There is not enough stock to issue that quantity.');
  const movement={productId:product.id,productName:product.name,direction:values.direction,quantity,unit:product.unit||'units',leadId:project?.id||'',tenantId:tenantId(),assignedTo:uid(),movementDate:values.movementDate,notes:values.notes,createdAt:stamp(),createdBy:uid()};
  if(isDemo){product.quantity=newQuantity;product.updatedAt=stamp();movement.id='SM-'+Date.now().toString(36)+Math.floor(Math.random()*999);db.stockMovements.unshift(movement);saveDemo()}
  else{
   const productRef=fb.api.doc(fb.store,'inventory',product.id),movementRef=fb.api.doc(fb.api.collection(fb.store,'stockMovements'));
   await fb.api.runTransaction(fb.store,async transaction=>{const snapshot=await transaction.get(productRef);if(!snapshot.exists())throw Error('Product no longer exists. Refresh and retry.');const current=num(snapshot.data().quantity);if(values.direction==='issue'&&current<quantity)throw Error('There is not enough stock to issue that quantity. Refresh and retry.');transaction.update(productRef,{quantity:current+delta,updatedAt:stamp()});transaction.set(movementRef,movement)})
  }
 })
}
function renderTeam(team){
 if(!canViewTeam(team))return empty('You do not have permission to view this team.');
 const canManage=canManageTeam(team),roles=superAdmin()?(team==='sales'?['business_owner','sales_manager','sales_executive']:['project_manager','project_executive']):teamRoles(team),users=db.users.filter(user=>user.active!==undefined&&roles.includes(user.role)),activeMembers=users.filter(user=>user.active===true),inactiveMembers=users.filter(user=>user.active!==true),memberLabel=superAdmin()?'Company users':team==='sales'?'Sales Team':'Project Team',activityLabel=team==='sales'?'Assigned leads':'Assigned projects';
 const activeUsers=num(db.workspace?.activeUserCount),seatLimit=planSeatLimit(),overLimit=activeUsers>seatLimit,roleAllocationFull=canManage&&!teamHasAvailableRole(team),teamLabel=team==='sales'?'Sales Team':'Project Team',teamRolesWithAllocation=(superAdmin()?['business_owner',...teamRoles(team)]:teamRoles(team)).some(role=>planRoleLimit(role)>0),roleLimitNotice=roleAllocationFull?` ${workspacePlan().name} has no available ${teamLabel} role slots. ${teamRolesWithAllocation?'Upgrade the plan or deactivate an active member before adding or reactivating one.':'Upgrade the plan to add users to this team.'}`:'',seatUsage=Number.isFinite(seatLimit)?`${activeUsers} of ${planSeatLabel()} active seats used.`:`${activeUsers} active users.`;
 const rowAction=user=>businessManager()||canManage&&user.role===memberRole(team)?`<button class="cell-action" data-act="edit-team" data-id="${esc(user.id)}">Manage →</button>`:'View only';
 const notice=canManage?'To add a member, create or invite their Firebase Authentication account first, then enter the matching UID. Deactivating a profile removes CRM access without deleting its Firebase login.':'Read-only access. Contact a Business Owner or Sales Manager to update sales team access.';
 const memberTable=members=>table(['Employee','Login email','Role',activityLabel,'Status','Action'],members.map(user=>`<tr><td>${userChip(user.id)}</td><td>${esc(user.email||'—')}</td><td>${esc(roleLabel(user.role))}</td><td>${team==='sales'?db.leads.filter(lead=>lead.assignedTo===user.id).length:db.installations.filter(project=>project.assignedTo===user.id).length}</td><td>${user.active?tag('Active'):tag('Inactive')}</td><td>${rowAction(user)}</td></tr>`).join(''));
 return `<div class="panel"><div class="table-top"><div><div class="panel-title">${memberLabel} <span class="muted-small">(${activeMembers.length} active${inactiveMembers.length?`, ${inactiveMembers.length} inactive hidden`:''})</span></div><div class="panel-subtitle">${superAdmin()?'Manage every provisioned user in the selected company.':canManage?'Provision login accounts in Firebase Authentication first.':'View-only roster.'} ${seatUsage}</div></div></div>${memberTable(activeMembers)}${inactiveMembers.length?`<details class="inactive-team-members"><summary>Show ${inactiveMembers.length} inactive account${inactiveMembers.length===1?'':'s'}</summary>${memberTable(inactiveMembers)}</details>`:''}<div class="panel-head"><div class="info-note" style="width:100%">${notice}${roleLimitNotice}${overLimit?` ${activeUsers} active users exceed this plan's ${planSeatLabel()} limit; deactivate accounts before adding or reactivating users.`:''}</div></div></div>`
}
function renderProfile(){
 const authUser=fb.auth?.currentUser,providers=authUser?.providerData?.map(p=>p.providerId)||[],signInMethod=isDemo?'Demo account':providers.includes('google.com')?'Google':providers.includes('password')?'Email and password':'Firebase Authentication',email=currentUser.email||authUser?.email||'—',rows=[['Name',currentUser.name||'Team member'],['Email',email],['Company',companyName()],['Role',roleLabel(currentUser.role)],['Sign-in method',signInMethod],['Account ID',isDemo?'Demo account':uid()]],profile=db.workspace?.companyProfile||{},defaults=db.workspace?.quotationDefaults||{},canManage=canManageCompanyProfile();
 const companyForm=canManage?`<div class="divider"></div><h3>Company profile</h3><p>These details appear on new quotations. The company name is also shown throughout your workspace.</p><div class="form-grid">${input('companyName','Company name',db.workspace?.name||companyName(),'text',true,'maxlength="120"')}${input('companyAddress','Business address',profile.address||'','text',false,'maxlength="500"')}${input('companyPhone','Company phone',profile.phone||'','tel',false,'maxlength="40"')}${input('companyEmail','Company email',profile.email||'','email',false,'maxlength="160"')}${input('companyGstin','GSTIN',profile.gstin||'','text',false,'maxlength="30"')}${input('companySignatory','Authorized signatory',profile.authorizedSignatory||'','text',false,'maxlength="120"')}<div class="full"><label for="scopeInclusions">Default scope / inclusions</label><textarea id="scopeInclusions" name="scopeInclusions" maxlength="10000">${esc(defaults.scopeInclusions||'')}</textarea></div><div class="full"><label for="companyTerms">Default terms and conditions</label><textarea id="companyTerms" name="companyTerms" maxlength="10000">${esc(defaults.termsAndConditions||'')}</textarea></div></div><button class="btn primary" type="button" data-save-company-profile>Save company profile</button>`:`<div class="divider"></div><h3>Company profile</h3>${table(['Company detail','Value'],[['Address',profile.address],['Phone',profile.phone],['Email',profile.email],['GSTIN',profile.gstin],['Authorized signatory',profile.authorizedSignatory]].map(([label,value])=>`<tr><td><strong>${esc(label)}</strong></td><td>${esc(value||'—')}</td></tr>`).join(''))}<h3>Default quotation text</h3><p><strong>Scope / inclusions:</strong><br>${esc(defaults.scopeInclusions||'—')}</p><p><strong>Terms and conditions:</strong><br>${esc(defaults.termsAndConditions||'—')}</p>`;return `<div class="panel settings-card"><h3>${esc(currentUser.name||'My profile')}</h3><p>Account details for your ${esc(companyName())} workspace.</p><div class="divider"></div>${table(['Profile detail','Value'],rows.map(([label,value])=>`<tr><td><strong>${esc(label)}</strong></td><td>${esc(value)}</td></tr>`).join(''))}${companyForm}</div>`
}
function chooseDemoPlan(planId){const plan=PLAN_LIMITS[planId];if(!isDemo||!plan){toast('Choose a valid plan from the demo portal.',true);return}const changes=applyDemoPlan(planId),seatNote=planSeatChangeNote(changes,plan.seats);showApp();toast(`${plan.name} demo preview selected.${seatNote} No payment or live subscription is created.`)}
function renderDemoPlanChooser(){const currentPlan=normalizePlanId(db.workspace?.plan);return `<span class="demo-plan-chooser-label">Try a plan</span><div class="demo-plan-quick-options">${Object.entries(PLAN_LIMITS).map(([id,plan])=>`<button class="demo-plan-quick-option ${id===currentPlan?'selected':''}" type="button" data-demo-plan="${id}" aria-pressed="${id===currentPlan}"><strong>${esc(plan.name)}</strong><span>${money(plan.monthlyPrice)} / month${plan.annualPrice?` · ${money(plan.annualPrice)} / year`:''}</span></button>`).join('')}</div>`}
function renderSubscription(){const planId=normalizePlanId(db.workspace?.plan),activeUsers=num(db.workspace?.activeUserCount),seatLimit=planSeatLimit(),overLimit=activeUsers>seatLimit,planCards=isDemo?`<div class="demo-plan-grid">${Object.entries(PLAN_LIMITS).map(([id,plan])=>`<article class="demo-plan-card ${id===planId?'selected':''}"><h4>${esc(plan.name)}</h4><div class="demo-plan-price"><strong>${money(plan.monthlyPrice)}</strong><span>/ month</span></div><p class="demo-plan-annual">${plan.annualPrice?`${money(plan.annualPrice)} / year`:'Self-service · no annual fee'}</p><p class="demo-plan-seats">${planSeatDescription(id)}</p><ul>${plan.features.map(feature=>`<li>${esc(PLAN_FEATURE_LABELS[feature]||feature)}</li>`).join('')}</ul><button class="btn ${id===planId?'subtle':'primary'}" type="button" data-demo-plan="${id}" ${id===planId?'disabled':''}>${id===planId?'Current plan':`Try ${esc(plan.name)}`}</button></article>`).join('')}</div>`:'';return `<div class="panel settings-card ${isDemo?'demo-subscription':''}"><h3>${esc(companyName())} — ${isDemo?'demo preview':'live company portal'}</h3><p>${isDemo?'Explore each plan with sample data. Your choice is saved only in this browser; no payment or live subscription is created.':'Your team signs in through Firebase Authentication and shares data via Cloud Firestore.'}</p><div class="divider"></div><h3>Company subscription</h3><p>Current plan: <strong>${esc(workspacePlan().name)}</strong> · ${activeUsers} active users · ${planSeatDescription(planId)}.</p>${overLimit?`<div class="info-note">${activeUsers} active users exceed this plan's ${planSeatLabelFor(seatLimit)} total allocation. Deactivate accounts before adding or reactivating users.</div>`:''}${isDemo?`<h3 class="demo-plans-heading">Choose a plan to preview</h3>${planCards}<p class="demo-plan-note">Prices match the published plans and exclude GST. Downgrades deactivate users beyond each role allocation; upgrades reactivate previously plan-disabled accounts when a role slot is available. Manually disabled accounts remain disabled.</p>`:'<div class="info-note">Subscription details are read-only. Contact a Super Admin to change your plan or account status.</div>'}</div>`}
function renderGlobalSubscriptions(){const planOptions=Object.entries(PLAN_LIMITS).map(([id,plan])=>({id,name:`${plan.name} · ${planSeatDescription(id)}`}));const demoNotice=isDemo?'<div class="info-note">Preview only: these fictional companies and changes are stored in this browser. No Firebase account or live subscription is involved.</div>':'';const onboarding=isDemo?'<div class="subscription-create"><h3>Company onboarding</h3><p>Live onboarding is disabled in this local preview. It requires a pre-created Firebase Authentication account.</p></div>':`<div class="subscription-create"><h3>Onboard a company</h3><p>Create the owner's Firebase Authentication account first. Enter that account's exact UID below; the new workspace starts with empty CRM data.</p><div class="form-grid">${input('newCompanyName','Company name','','text',true)}${input('newOwnerName','Admin name','','text',true)}${input('newOwnerEmail','Admin email','','email',true)}${input('newOwnerUid','Pre-created Firebase Auth UID','','text',true)}${select('newCompanyPlan','Subscription tier',planOptions,'starter')}</div><button class="btn primary" type="button" data-create-company>Create workspace</button></div>`;return `<div class="panel subscription-admin"><h2>Company subscriptions</h2><p>Manage all companies and select a workspace to access its CRM records, team, reports, and settings.</p>${demoNotice}${onboarding}<div class="subscription-list"><h3>All companies (${db.workspaces.length})</h3>${table(['Company','Plan','Active users','Status','Subscription management'],db.workspaces.map(workspace=>`<tr><td><strong>${esc(workspace.name||'Unnamed company')}</strong><br><span class="muted-small">${esc(workspace.id)}</span></td><td><select aria-label="Plan for ${esc(workspace.name)}" data-company-plan="${esc(workspace.id)}">${planOptions.map(plan=>`<option value="${esc(plan.id)}" ${workspace.plan===plan.id?'selected':''}>${esc(plan.name.split(' · ')[0])}</option>`).join('')}</select></td><td>${num(workspace.activeUserCount)}</td><td>${tag(workspace.active?'Active':'Suspended')}</td><td><button class="btn subtle" type="button" data-update-company-plan="${esc(workspace.id)}">Save plan</button> <button class="btn ${workspace.active?'danger':'subtle'}" type="button" data-toggle-company-status="${esc(workspace.id)}">${workspace.active?'Suspend':'Reactivate'}</button></td></tr>`).join(''))}</div></div>`}
async function createCompanyWorkspace(){if(!superAdmin()||isDemo)return;const value=name=>String($(`#page-content [name="${name}"]`)?.value||'').trim(),name=value('newCompanyName'),ownerName=value('newOwnerName'),email=value('newOwnerEmail'),ownerUid=value('newOwnerUid'),plan=value('newCompanyPlan');if(!name||!ownerName||!email||!ownerUid||!PLAN_LIMITS[plan]){toast('Enter the company name, owner details, Firebase Auth UID, and a valid plan.',true);return}if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){toast('Enter a valid business owner email address.',true);return}if(ownerUid.length>128||ownerUid.includes('/')){toast('Enter the exact Firebase Auth UID (up to 128 characters).',true);return}try{const workspaceId=crypto.randomUUID(),updatedAt=stamp(),workspaceRef=fb.api.doc(fb.store,'workspaces',workspaceId),directoryRef=fb.api.doc(fb.store,'tenantDirectory',workspaceId),ownerRef=fb.api.doc(fb.store,'users',ownerUid),activeRoleCounts={business_owner:1,sales_manager:0,sales_executive:0,project_manager:0,project_executive:0},metadata={name,plan,active:true,activeUserCount:1,activeRoleCounts,updatedAt},batch=fb.api.writeBatch(fb.store);batch.set(workspaceRef,metadata);batch.set(directoryRef,metadata);batch.set(ownerRef,{name:ownerName,email,role:'business_owner',active:true,tenantId:workspaceId});await batch.commit();await fetchWorkspaces();render();$('#workspace-plan-label').textContent=`${db.workspaces.length} companies`;toast(`${name} workspace created with empty CRM data.`)}catch(error){loginError(error)}}
async function updateCompanyPlan(workspaceId){if(!superAdmin())return;const plan=$(`#page-content [data-company-plan="${CSS.escape(workspaceId)}"]`)?.value;if(!PLAN_LIMITS[plan]){toast('Select a valid subscription tier.',true);return}try{let changes={activatedCount:0,deactivatedCount:0};if(isDemo){const workspace=db.workspaces.find(item=>item.id===workspaceId);if(!workspace)return;workspace.plan=plan;changes=db.workspace?.id===workspaceId?applyDemoPlan(plan):await selectSuperAdminWorkspace(workspaceId);if(!changes)return;saveDemo()}else{changes=await reconcileWorkspacePlan(workspaceId,plan);await fetchWorkspaces();if(db.workspace?.id===workspaceId)await fetchRecords()}render();showApp();toast(`${isDemo?'Demo only: ':''}${db.workspaces.find(item=>item.id===workspaceId)?.name||'Company'} subscription updated to ${PLAN_LIMITS[plan].name}.${planSeatChangeNote(changes,PLAN_LIMITS[plan].seats)}`)}catch(error){loginError(error)}}
async function toggleCompanyStatus(workspaceId){if(!superAdmin())return;const workspace=db.workspaces.find(item=>item.id===workspaceId);if(!workspace)return;if(isDemo){workspace.active=!workspace.active;if(db.workspace?.id===workspaceId)db.workspace.active=workspace.active;saveDemo();render();showApp();toast(`Demo only: ${workspace.name} is now ${workspace.active?'active':'suspended'}.`);return}try{const active=!workspace.active,updatedAt=stamp(),batch=fb.api.writeBatch(fb.store);batch.update(fb.api.doc(fb.store,'workspaces',workspaceId),{active,updatedAt});batch.update(fb.api.doc(fb.store,'tenantDirectory',workspaceId),{active,updatedAt});await batch.commit();await fetchWorkspaces();if(db.workspace?.id===workspaceId)await fetchRecords();render();showApp();toast(`${workspace.name} workspace ${active?'suspended':'reactivated'}.`)}catch(error){loginError(error)}}
async function saveWorkspacePlan(){if(!superAdmin()){toast('Only a Super Admin can change the subscription tier.',true);return}const plan=$('#page-content [name="workspacePlan"]')?.value;if(!PLAN_LIMITS[plan]){toast('Select a valid subscription tier.',true);return}try{const changes=isDemo?applyDemoPlan(plan):await reconcileWorkspacePlan(tenantId(),plan);await refresh();showApp();$('#workspace-plan-label').textContent=`${workspacePlan().name} · ${planSeatUsageLabel(num(db.workspace?.activeUserCount))}`;toast(`Workspace plan set to ${PLAN_LIMITS[plan].name}.${planSeatChangeNote(changes,PLAN_LIMITS[plan].seats)}`)}catch(error){loginError(error)}}
function bindFilters(){let t=$('#filter-search'),f=$('#filter-status');if(t)t.addEventListener('input',e=>{searchText=e.target.value; const cursor=e.target.selectionStart;render();let n=$('#filter-search');if(n){n.focus();n.setSelectionRange(cursor,cursor)}});if(f)f.addEventListener('change',e=>{selectedFilter=e.target.value;render()})}
function globalSearchMatches(query){
 const term=query.trim().toLowerCase();if(!term)return [];
 const sources=[
  {type:'lead',label:'Lead',page:'leads',collection:'leads',rows:visible(db.leads),title:r=>r.customerName,detail:r=>`${r.phone||'No phone'} · ${r.city||'No city'} · ${r.stage}`,text:r=>[r.id,r.customerName,r.phone,r.city,r.category,r.stage,r.source,r.notes,r.capacityKw].join(' ')},
  {type:'followup',label:'Follow-up',page:'followups',collection:'followups',rows:visible(db.followups),title:r=>leadOf(r.leadId)?.customerName||'Follow-up',detail:r=>`${r.type} · ${dateLabel(r.dueDate)} · ${r.status}`,text:r=>[r.id,leadOf(r.leadId)?.customerName,r.type,r.dueDate,r.status,r.notes].join(' ')},
  {type:'quotation',label:'Quotation',page:'quotations',collection:'quotations',rows:visible(db.quotations),title:r=>`${quotationReference(r)} · ${leadOf(r.leadId)?.customerName||'Customer'}`,detail:r=>`${r.systemType} · ${r.status} · ${money(r.price)}`,text:r=>[quotationReference(r),r.id,leadOf(r.leadId)?.customerName,r.systemType,r.status,r.notes,r.price,r.capacityKw].join(' ')},
  {type:'installation',label:'Installation',page:'installations',collection:'installations',rows:visible(db.installations),title:r=>leadOf(r.leadId)?.customerName||'Installation',detail:r=>`${r.status} · ${r.installer||'No installer'} · ${dateLabel(r.targetDate)}`,text:r=>[r.id,leadOf(r.leadId)?.customerName,leadOf(r.leadId)?.city,r.status,r.installer,r.notes,r.targetDate,r.capacityKw].join(' ')},
  {type:'collection',label:'Collection',page:'payments',collection:'payments',rows:visible(db.payments),title:r=>leadOf(r.leadId)?.customerName||'Collection',detail:r=>`${r.kind} · ${r.status} · ${money(r.amount)}`,text:r=>[r.id,leadOf(r.leadId)?.customerName,r.kind,r.status,r.amount,r.dueDate].join(' ')}
  ,{type:'survey',label:'Site survey',page:'surveys',collection:'surveys',rows:visible(db.surveys),title:r=>leadOf(r.leadId)?.customerName||'Site survey',detail:r=>`${r.status} · ${dateLabel(r.surveyDate)}`,text:r=>[r.id,leadOf(r.leadId)?.customerName,r.discom,r.status,r.notes].join(' ')}
  ,{type:'subsidy',label:'Subsidy',page:'subsidies',collection:'subsidies',rows:visible(db.subsidies),title:r=>leadOf(r.leadId)?.customerName||'Subsidy application',detail:r=>`${r.status} · ${r.applicationNo||'No application number'}`,text:r=>[r.id,leadOf(r.leadId)?.customerName,r.applicationNo,r.status,r.notes].join(' ')}
  ,{type:'loan',label:'Loan',page:'loans',collection:'loans',rows:visible(db.loans),title:r=>leadOf(r.leadId)?.customerName||'Solar loan',detail:r=>`${r.bank||'Lender'} · ${r.status}`,text:r=>[r.id,leadOf(r.leadId)?.customerName,r.bank,r.applicationNo,r.status].join(' ')}
  ,{type:'serviceTicket',label:'Service ticket',page:'afterSales',collection:'serviceTickets',rows:visible(db.serviceTickets),title:r=>leadOf(r.leadId)?.customerName||'Service ticket',detail:r=>`${r.ticketType} · ${r.status}`,text:r=>[r.id,r.ticketNo,leadOf(r.leadId)?.customerName,r.ticketType,r.status,r.notes].join(' ')}
 ];
 return sources.flatMap(source=>source.rows.flatMap(record=>{
  const title=source.title(record),searchable=source.text(record).toLowerCase();if(!searchable.includes(term))return [];
  return [{type:source.type,label:source.label,page:source.page,collection:source.collection,id:record.id,title,detail:source.detail(record),score:title.toLowerCase().startsWith(term)?0:1}]
 })).sort((a,b)=>a.score-b.score||a.title.localeCompare(b.title)).slice(0,10)
}
function renderGlobalSearch(){
 const input=$('#global-search-input'),results=$('#global-search-results'),matches=globalSearchMatches(input.value);
 if(!input.value.trim()){results.innerHTML='';results.classList.add('hidden');input.setAttribute('aria-expanded','false');return}
 results.innerHTML=matches.length?matches.map(result=>`<button type="button" class="global-search-result" role="option" data-global-search-type="${result.type}" data-global-search-id="${esc(result.id)}"><span class="global-search-kind">${result.label}</span><span class="global-search-result-copy"><strong>${esc(result.title)}</strong><small>${esc(result.detail)}</small></span><span class="global-search-arrow" aria-hidden="true">→</span></button>`).join(''):'<div class="global-search-empty" role="status">No matching records</div>';
 results.classList.remove('hidden');input.setAttribute('aria-expanded','true')
}
function closeGlobalSearch(){const input=$('#global-search-input'),results=$('#global-search-results');if(!input||!results)return;results.classList.add('hidden');input.setAttribute('aria-expanded','false')}
function openGlobalSearchResult(type,id){
 const targets={lead:{collection:'leads',page:'leads',open:openLead},followup:{collection:'followups',page:'followups',open:openFollowup},quotation:{collection:'quotations',page:'quotations',open:openQuote},installation:{collection:'installations',page:'installations',open:openInstallation},collection:{collection:'payments',page:'payments',open:openPayment},survey:{collection:'surveys',page:'surveys',open:openFeatureRecord,kind:'survey'},subsidy:{collection:'subsidies',page:'subsidies',open:openFeatureRecord,kind:'subsidy'},loan:{collection:'loans',page:'loans',open:openFeatureRecord,kind:'loan'},serviceTicket:{collection:'serviceTickets',page:'afterSales',open:openFeatureRecord,kind:'serviceTicket'}},target=targets[type],record=target&&db[target.collection].find(item=>item.id===id);
 if(!target||!record){toast('Record not found',true);return}
 closeGlobalSearch();$('#global-search-input').value='';goPage(target.page);target.kind?target.open(target.kind,record):target.open(record)
}
function goPage(p){if(!PAGES[p])return;if(!featurePageAllowed(p)){toast(['quotations','quotationConfig'].includes(p)?'Quotation features are no longer available.':p==='subscription'?`${PAGES[p][0]} is available only to a Super Admin.`:p==='salesTeam'||p==='projectTeam'?'You do not have permission to manage this team.':`${workspacePlan().name} does not include ${PAGES[p][0]}.`,true);return}closeGlobalSearch();if(p!=='technicalInstallation'){technicalProjectId='';technicalDraft=null;stopTechnicalCamera()}currentPage=p==='technicalInstallation'?'installations':p;persistCurrentPage();searchText='';selectedFilter='';$('#sidebar').classList.remove('open');$('#mobile-overlay').classList.add('hidden');if(p==='documentationTasks'&&(isDemo||elevated()))syncDocumentationTaskRecords().then(render).catch(error=>{toast(error.message||'Unable to synchronize documentation tasks.',true);render()});render();window.scrollTo({top:0,behavior:'smooth'})}
function input(name,label,val='',type='text',required=false,extra=''){return `<label>${label}<input name="${name}" type="${type}" value="${esc(val)}" ${required?'required':''} ${extra}></label>`}
function select(name,label,options,current,required=true){return `<label>${label}<select name="${name}" ${required?'required':''}>${options.map(x=>{let val=typeof x==='string'?x:x.id;let txt=typeof x==='string'?x:x.name;return `<option value="${esc(val)}" ${String(val)===String(current)?'selected':''}>${esc(txt)}</option>`}).join('')}</select></label>`}
function textarea(name,label,val=''){return `<label class="full">${label}<textarea name="${name}">${esc(val)}</textarea></label>`}
function choiceLeads(onlyWon=false){return visible(db.leads).filter(l=>!onlyWon||l.stage==='Won').map(l=>({id:l.id,name:l.customerName+' · '+fmtKw(l.capacityKw)}))}
function assignees(current){return select('assignedTo','Assigned salesperson',db.users.filter(u=>u.active&&['sales_executive','sales_manager'].includes(u.role)).map(u=>({id:u.id,name:u.name})),current||defaultRecordAssignee())}
function historyPanelMarkup(recordType,recordId){const entries=db.history.filter(x=>x.recordType===recordType&&x.recordId===recordId).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));return `<section class="record-history"><div class="record-history-heading"><h3>History</h3><span>Read-only timeline</span></div><div class="history-list">${entries.length?entries.map(x=>`<article class="history-entry"><div class="history-entry-top"><strong>${esc(x.event||'Comment added')}</strong><time>${esc(x.createdAt?new Date(x.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'')}</time></div><div class="history-author">${esc(x.actorName||'Team member')}</div>${Object.prototype.hasOwnProperty.call(x,'newValue')?`<div class="history-change"><div><span>Previous · ${esc(x.fieldLabel||'Value')}</span><p>${esc(x.previousValue||'(empty)')}</p></div><div><span>Updated · ${esc(x.fieldLabel||'Value')}</span><p>${esc(x.newValue||'(empty)')}</p></div></div>`:''}${x.comment?`<p>${esc(x.comment)}</p>`:''}</article>`).join(''):'<div class="empty">No history yet.</div>'}</div><div class="record-history-compose"><label for="record-history-comment">Add a comment</label><textarea id="record-history-comment" maxlength="2000" placeholder="Record a conversation or update..."></textarea><button type="button" class="btn subtle" data-add-history>Add comment</button></div></section>`}
function bindRecordHistory(root,recordMeta){const button=root.querySelector('[data-add-history]');if(!button)return;button.addEventListener('click',async()=>{const textarea=root.querySelector('#record-history-comment'),comment=textarea.value.trim();if(!comment)return;button.disabled=true;try{await createHistory({...recordMeta,event:'Comment added',comment});if(!isDemo)await fetchRecords();root.querySelector('.record-history').outerHTML=historyPanelMarkup(recordMeta.recordType,recordMeta.recordId);bindRecordHistory(root,recordMeta);toast('Comment added to history')}catch(err){loginError(err)}finally{const nextButton=root.querySelector('[data-add-history]');if(nextButton)nextButton.disabled=false}})}
function openModal(title,subtitle,fields,onSave,recordMeta,submitLabel='Save record →'){
 const root=$('#modal-root');
 root.innerHTML=`<div class="modal-layer"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-header"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="icon-btn" id="close-modal" aria-label="Close">✕</button></div><form id="modal-form" style="display:contents"><div class="modal-body"><div class="form-grid">${fields}</div>${recordMeta?historyPanelMarkup(recordMeta.recordType,recordMeta.recordId):''}</div><div class="modal-foot"><button type="button" class="btn subtle" id="cancel-modal">Cancel</button><button id="save-modal" type="submit" class="btn primary">${esc(submitLabel)}</button></div></form></div></div>`;
 root.querySelector('.modal-layer').addEventListener('click',e=>{if(e.target.classList.contains('modal-layer'))closeModal()});
 $('#close-modal').onclick=closeModal;$('#cancel-modal').onclick=closeModal;
 $('#modal-form').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;busy=true;$('#save-modal').disabled=true;
  try{const data=Object.fromEntries(new FormData(e.target).entries());await onSave(data);closeModal();await refresh();toast('Saved successfully')}
  catch(err){loginError(err)}
  finally{busy=false;const button=$('#save-modal');if(button)button.disabled=false}
 });
 const productSelect=root.querySelector('[name="productId"]');
 if(productSelect)productSelect.addEventListener('change',()=>{
  const product=db.catalog.find(item=>item.id===productSelect.value);if(!product)return;
  root.querySelector('[name="unitPrice"]').value=product.unitRate;
  root.querySelector('[name="gstRate"]').value=String(DEFAULT_GST_RATE)
 });
 const lineItemsField=root.querySelector('[name="lineItems"]');
 if(lineItemsField){
  const lines=JSON.parse(lineItemsField.value||'[]'),list=root.querySelector('[data-quote-lines]');
  const renderLines=()=>{
   lineItemsField.value=JSON.stringify(lines);
   list.innerHTML=lines.length?`<div class="quote-line-list">${lines.map((item,index)=>`<div class="quote-line-row"><strong>${esc(item.productName)}${item.unit?`<small>${esc(item.unit)}</small>`:''}${item.components?.length?`<small class="quote-line-components">${esc(item.components.map(solarKitComponentSummary).join('\n'))}</small>`:''}</strong><label>Qty<input type="number" min="0.01" step="0.01" data-quote-line-index="${index}" data-quote-line-field="quantity" value="${esc(item.quantity)}"></label><strong data-quote-line-total="${index}">${money(num(item.quantity)*num(item.unitPrice))}</strong><button class="cell-action" type="button" data-remove-quote-line="${index}" aria-label="Remove ${esc(item.productName)}">Remove</button></div>`).join('')}</div>`:'<p class="info-note">Apply a solar kit or add one or more catalog products to calculate the project quote.</p>'
  };
  list.addEventListener('input',event=>{
   const control=event.target.closest('[data-quote-line-field]');if(!control)return;
   const index=Number(control.dataset.quoteLineIndex),field=control.dataset.quoteLineField;
   lines[index][field]=num(control.value);lineItemsField.value=JSON.stringify(lines);
   const item=lines[index],total=list.querySelector(`[data-quote-line-total="${index}"]`);
   if(total)total.textContent=money(num(item.quantity)*num(item.unitPrice))
  });
  const productPick=root.querySelector('[name="quoteProductPick"]');
  root.querySelector('[data-quote-add]').addEventListener('click',()=>{
   const product=db.catalog.find(item=>item.id===productPick.value),quantity=num(root.querySelector('[name="quoteQuantity"]').value),unitPrice=num(product?.unitRate);
   if(!product||quantity<=0||unitPrice<=0){toast('Select a catalog product with a positive unit rate and enter a positive quantity, or apply a solar kit.',true);return}
   lines.push({productId:product.id,productName:product.name,quantity,unit:product.unit||'',unitPrice});
   renderLines()
  });
  list.addEventListener('click',event=>{
   const remove=event.target.closest('[data-remove-quote-line]');if(!remove)return;
   lines.splice(Number(remove.dataset.removeQuoteLine),1);renderLines()
  });
  const packagePick=root.querySelector("[name=solarPackageId]"),solarPackages=activeSolarPackages();
    const categoryPick=root.querySelector('[name="kitCategoryId"]'),systemTypePick=root.querySelector('[name="systemType"]'),panelPick=root.querySelector('[name="panelClassification"]'),systemConfigPick=root.querySelector('[name="systemConfigurationId"]'),capacityField=root.querySelector('[name="capacityKw"]'),phasePick=root.querySelector('[name="phase"]'),structurePick=root.querySelector('[name="structureConfigurationId"]'),batteryPick=root.querySelector('[name="batteryConfiguration"]'),bomPick=root.querySelector('[name="bomTemplateId"]'),bomUserField=root.querySelector('[name="bomUserQuantities"]'),configPreview=root.querySelector('[data-configured-quote-preview]'),quotationPriceField=root.querySelector('[name="quotationPrice"]'),batteryField=root.querySelector('[data-battery-configuration]');
  const configuredValues=()=>{const formData=new FormData(root.querySelector('#modal-form')),values=Object.fromEntries(formData.entries());values.optionalUpgradeIds=[...root.querySelectorAll('[name="optionalUpgradeId"]:checked')].map(control=>control.value);return values};
  const refreshConfiguredOptions=()=>{
   const previousPackage=packagePick.value;
   const systemsForSelection=activeQuotationConfigurations('systemConfigurations').filter(item=>item.systemType===systemTypePick.value);
   const previousSystem=systemConfigPick.value;
   systemConfigPick.innerHTML=`<option value="">${systemsForSelection.length?'Select active system capacity':'No active system configurations'}</option>${systemsForSelection.map(item=>`<option value="${esc(item.id)}">${esc(item.name)} · ${fmtKw(item.actualSolarCapacityKw)} · ${esc(item.phase)}</option>`).join('')}`;
   systemConfigPick.value=systemsForSelection.some(item=>item.id===previousSystem)?previousSystem:systemsForSelection[0]?.id||'';
   const system=systemsForSelection.find(item=>item.id===systemConfigPick.value);
   if(system){
    panelPick.value=system.panelClassification;phasePick.value=system.phase;capacityField.value=system.actualSolarCapacityKw;capacityField.readOnly=true;
    batteryPick.value=batteryConfigurationForSystem(system);
    batteryField.classList.toggle('hidden',!batteryPick.value)
   }
   else{capacityField.readOnly=false;batteryPick.value='';batteryField.classList.add('hidden')}
   root.querySelectorAll('[name="optionalUpgradeId"]').forEach(control=>{
    const upgrade=activeQuotationConfigurations('optionalUpgrades').find(item=>item.id===control.value),compatible=!upgrade?.compatibleConfigurations?.length||upgrade.compatibleConfigurations.includes(system?.id);
    control.disabled=!compatible;if(!compatible)control.checked=false
   });
   const structure=activeQuotationConfigurations('structureConfigurations').find(item=>item.id===structurePick.value),selection={
    kitCategoryId:categoryPick.value,systemConfigurationId:system?.id||'',systemType:systemTypePick.value,
    panelClassification:panelPick.value,phase:phasePick.value,batteryConfiguration:batteryPick.value,
    structureConfigurationId:structure?.id||'',supplyScope:structure?.supplyScope||''
   };
   const matches=matchingBomTemplates(selection),previousBom=bomPick.value;
   bomPick.innerHTML=`<option value="">${matches.length?'Select active BOM template':'No active BOM matches this selection'}</option>${matches.map(item=>`<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('')}`;
   bomPick.value=matches.some(item=>item.id===previousBom)?previousBom:matches[0]?.id||'';
   const matchingPackages=solarPackages.filter(item=>item.kitCategoryId===categoryPick.value&&item.systemConfigurationId===system?.id&&item.structureConfigurationId===structure?.id&&item.bomTemplateId===bomPick.value);
   if(!matchingPackages.some(item=>item.id===packagePick.value))packagePick.value=matchingPackages[0]?.id||'';
   if(packagePick.value!==previousPackage){
    quotationPriceField.dataset.manual='';
    const overrideReasonField=root.querySelector('[name="priceOverrideReason"]');
    if(overrideReasonField)overrideReasonField.value=''
   }
   updateConfiguredPreview()
  };
  const updateConfiguredPreview=()=>{
   const lead=leadOf(root.querySelector('[name="leadId"]')?.value),values=configuredValues();
   if(!lead||!values.systemConfigurationId||!values.kitCategoryId||!values.structureConfigurationId){configPreview.innerHTML='Choose an active category, system capacity and structure to find its configured BOM and price.';return}
   try{
    const config=buildConfiguredQuote(values,lead,JSON.parse(bomUserField.value||'{}'));
    const bomRows=config.bom.map(item=>{
     const quantity=Number(item.quantity),unitPrice=num(item.customerUnitPrice),hasUnitPrice=Number.isFinite(unitPrice)&&unitPrice>0;
     const lineTotal=!Number.isFinite(quantity)?'As per design':hasUnitPrice?money(quantity*unitPrice):'Not itemized';
     return `<tr><td><strong>${esc(item.description)}</strong><small>${esc([item.make,item.capacity].filter(Boolean).join(' · ')||item.uom||'')}</small></td><td>${esc(item.quantity)}${item.uom?` ${esc(item.uom)}`:''}</td><td>${hasUnitPrice?money(unitPrice):'—'}</td><td>${lineTotal}</td></tr>`
    }).join('');
    configPreview.innerHTML=`<div class="quote-preview-summary"><div><span>Package price</span><strong>${money(config.configuredPrice)}</strong></div><div><span>GST (${config.tax.effectiveRate.toFixed(2)}%)</span><strong>${money(config.tax.taxAmount)}</strong></div><div><span>Customer total</span><strong>${money(config.tax.total)}</strong></div><div><span>Subsidy estimate</span><strong>${money(config.subsidy.amount)}</strong></div><div class="quote-preview-payable"><span>Estimated after subsidy</span><strong>${money(Math.max(0,config.tax.total-config.subsidy.amount))}</strong></div></div><div class="table-scroll quote-preview-table-wrap"><table class="table quote-preview-table"><thead><tr><th>Material / service</th><th>Quantity</th><th>Unit selling price</th><th>Line total</th></tr></thead><tbody>${bomRows||'<tr><td colspan="4">No displayable BOM items.</td></tr>'}</tbody></table></div><p class="muted-small">${esc(config.category.name)} · ${esc(config.system.name)} · ${esc(config.structure.name)} · ${config.bom.length} BOM items. Subsidy is an estimate only.</p>`;
    if(quotationPriceField&&quotationPriceField.dataset.manual!=='true'){
     quotationPriceField.value=Math.round((config.tax.total+Number.EPSILON)*100)/100;
    }
   }catch(error){configPreview.innerHTML=esc(error.message||'Complete the configured selection to preview price and tax.')}
  };
  packagePick.addEventListener('change',()=>{
   const selected=solarPackages.find(item=>item.id===packagePick.value);if(!selected)return;
   quotationPriceField.dataset.manual='';
   const overrideReasonField=root.querySelector('[name="priceOverrideReason"]');if(overrideReasonField)overrideReasonField.value='';
   systemTypePick.value=selected.systemType;categoryPick.value=selected.kitCategoryId;systemConfigPick.value=selected.systemConfigurationId;
   structurePick.value=selected.structureConfigurationId;bomPick.value=selected.bomTemplateId;
   refreshConfiguredOptions()
  });
  const quotationTemplatePick=root.querySelector('[name="quotationTemplateId"]');
  quotationTemplatePick?.addEventListener('change',()=>{
   const template=activeQuotationTemplates.find(item=>item.id===quotationTemplatePick.value);if(!template)return;
   for(const field of ['termsAndConditions','paymentTerms','companyScope','customerScope','exclusions','warranty','bankDetails','authorizedSignatory']){const control=root.querySelector(`[name="${field}"]`);if(control)control.value=template[field]||''}
   if(template.paymentTemplateId&&activePaymentTemplates.some(item=>item.id===template.paymentTemplateId))root.querySelector('[name="paymentTemplateId"]').value=template.paymentTemplateId;
   if(num(template.validityDays)>0)root.querySelector('[name="validUntil"]').value=isoOffset(num(template.validityDays))
  });
  [categoryPick,systemTypePick,systemConfigPick,structurePick].forEach(control=>control?.addEventListener('change',refreshConfiguredOptions));
  bomPick.addEventListener('change',updateConfiguredPreview);
  root.querySelectorAll('[name="optionalUpgradeId"]').forEach(control=>control.addEventListener('change',updateConfiguredPreview));
  root.querySelector('[name="discountAmount"]')?.addEventListener('input',updateConfiguredPreview);
  quotationPriceField?.addEventListener('input',()=>{quotationPriceField.dataset.manual='true'});
  if(quotationPriceField?.value)quotationPriceField.dataset.manual='true';
  refreshConfiguredOptions();
  renderLines();
 }
 const leadSelect=root.querySelector('[name="leadId"]'),capacityInput=root.querySelector('[name="capacityKw"]'),centralInput=root.querySelector('[name="centralSubsidy"]');
 if(leadSelect&&capacityInput){
  const updateLeadDefaults=resetCapacity=>{
   const lead=leadOf(leadSelect.value);if(!lead)return;
   if(resetCapacity||!capacityInput.value)capacityInput.value=lead.capacityKw;
   if(centralInput&&centralInput.dataset.manual!=='true')centralInput.value=centralSubsidyEstimate(capacityInput.value,lead.category)
  };
  leadSelect.addEventListener('change',()=>{updateLeadDefaults(true);root.querySelector('[name="systemConfigurationId"]')?.dispatchEvent(new Event('change'))});
  updateLeadDefaults(false);
  capacityInput.addEventListener('input',()=>{
   const lead=leadOf(leadSelect.value);
   if(centralInput&&centralInput.dataset.manual!=='true'&&lead)centralInput.value=centralSubsidyEstimate(capacityInput.value,lead.category)
  });
  if(centralInput)centralInput.addEventListener('input',()=>{centralInput.dataset.manual='true'})
 }
 if(recordMeta)bindRecordHistory(root,recordMeta)
}
function closeModal(){$('#modal-root').innerHTML=''}
async function ensureProjectForWonLead(leadId){
 const quote=(db.quotations||[]).find(item=>item.leadId===leadId&&normalizeQuotationStatus(item.status)==='Accepted');
 const order=quote&&(db.salesOrders||[]).find(item=>item.quotationId===quote.id);
 return quote&&order?ensureProjectForAcceptedQuotation(quote,order):null;
}
async function ensureProjectForAcceptedQuotation(quote,order){
 if(normalizeQuotationStatus(quote?.status)!=='Accepted'||!order)return null;
 const lead=leadOf(quote.leadId);if(!lead)return null;
 const payments=associateUnlinkedBookingAdvances(db.payments||[],db.salesOrders||[],quote.leadId,order).map(payment=>({...payment,status:normalizePaymentStatus(payment.status)}));
 if(!bookingAdvanceVerified(payments,quote.leadId,order,quote))return null;
 const existing=(db.installations||[]).find(project=>project.orderId===order.id||project.quotationId===quote.id);
 const project=existing||{
  leadId:quote.leadId,quotationId:quote.id,orderId:order.id,assignedTo:quote.assignedTo||lead.assignedTo||uid(),
  capacityKw:num(quote.capacityKw||lead.capacityKw),installer:'',targetDate:isoOffset(21),status:INSTALLSTATUS[0],
  milestones:INSTALLSTATUS.map((name,index)=>({name,status:index===0?'In Progress':'Pending'})),
  technicalSignoff:{approved:false,evidence:'',approvedBy:'',approvedAt:''},
  notes:'Created automatically after the required booking advance was verified.',
  createdAt:stamp(),createdBy:uid(),updatedAt:stamp(),tenantId:tenantId()
 };
 let created=false;
 if(!existing){
  await createProjectRecord(project);created=true
 }
 const projectId=existing?.id||db.installations.find(item=>item.orderId===order.id||item.quotationId===quote.id)?.id;
 if(!projectId)throw Error('Unable to resolve the sequential project number.');
 const savedProject=db.installations.find(item=>item.id===projectId)||{...project,id:projectId};
 if(created)await createHistory({recordType:'project',recordId:projectId,leadId:quote.leadId,assignedTo:savedProject.assignedTo,event:'Project created after booking advance verification'});
 const currentOrder=db.salesOrders.find(item=>item.id===order.id);
 if(currentOrder?.status!=='Confirmed')await writeRecord('salesOrders',{status:'Confirmed',projectId,advanceVerifiedAt:stamp(),updatedAt:stamp()},order.id);
 const currentQuote=db.quotations.find(item=>item.id===quote.id);
 if(normalizeQuotationStatus(currentQuote?.status)==='Accepted')await writeRecord('quotations',{status:'Converted to Project',statusChangedAt:stamp(),statusChangedBy:uid(),statusReason:'Required booking advance verified; project created.',updatedAt:stamp()},quote.id);
 await ensureProjectPaymentMilestones(quote.leadId,projectId);
 return projectId
}
async function ensureAmcForCompletedProject(projectId,leadId,project){
 db.amcs=db.amcs||[];
 const existingAmc=db.amcs.find(amc=>amc.projectId===projectId||(amc.autoCreated&&amc.leadId===leadId&&amc.projectId===projectId));
 if(existingAmc)return existingAmc.id;
 const acceptedQuotation=db.quotations.find(quotation=>quotation.leadId===leadId&&['Accepted','Converted to Project'].includes(normalizeQuotationStatus(quotation.status)));
 const contractValue=num(acceptedQuotation?.customerPayable??acceptedQuotation?.price??0);
 const annualValue=Math.round(contractValue*.02);
 const startDate=today();
 const expiryDate=isoOffset(365);
 const amc={
  leadId,
  projectId,
  assignedTo:project.assignedTo||leadOf(leadId)?.assignedTo||uid(),
  contractNo:`AMC-${new Date().getFullYear()}-${String(projectId).replace(/[^A-Za-z0-9]/g,'').slice(-8)||Date.now().toString(36).toUpperCase()}`,
  scope:'Preventive maintenance, inverter health check, panel cleaning and performance monitoring',
  startDate,
  expiryDate,
  annualValue,
  status:'Active',
  autoCreated:true,
  notes:'Created automatically when the project was completed.',
  createdAt:stamp(),
  createdBy:uid(),
  updatedAt:stamp()
 };
 await writeRecord('amcs',amc);
 toast('Project completed — AMC record created automatically.');
 return amc.id;
}
function openLead(existing){let l=existing||{},ass=elevated()?assignees(l.assignedTo):'';openModal(existing?'Edit solar lead':'Register a new lead','Customer and solar project details',`${input('customerName','Customer / company name',l.customerName,'text',true)}${input('phone','Mobile number',l.phone,'tel',true)}${input('city','City / district',l.city)}${select('category','Project category',types,l.category||'Residential')}${input('capacityKw','Expected solar capacity (kWp)',l.capacityKw||'','number',true,'min="0.1" step="0.1"')}${input('monthlyBill','Monthly EB bill (₹)',l.monthlyBill||'','number',false,'min="0"')}${select('source','Lead source',SOURCES,l.source||'Referral')}${select('stage','Sales stage',STAGES,l.stage||'New')}${input('nextFollowUp','Next follow-up',l.nextFollowUp||today(),'date')}${ass}${textarea('notes','Customer requirement / remarks',l.notes||'')}`,
 async x=>{const assignedTo=elevated()?x.assignedTo:uid();if(existing&&terminalLeadStage(existing.stage)&&!businessManager()&&x.stage!==existing.stage)throw Error('Terminal leads require Business Owner reopening approval.');if(existing&&completedLeadStage(existing.stage)&&x.stage!==existing.stage&&!businessManager())throw Error('A commercially won lead can only be changed by the Business Owner.');if(existing&&terminalLeadStage(existing.stage)&&x.stage!==existing.stage){await createHistory({recordType:'sales',recordId:existing.id,leadId:existing.id,assignedTo,comment:'Business Owner reopened a terminal lead from '+existing.stage+' to '+x.stage,event:'Terminal lead reopened'});for(const collection of ['followups','surveys','quotations'])for(const record of (db[collection]||[]).filter(item=>item.leadId===existing.id&&item.closedAt)){await writeRecord(collection,collection==='followups'?{status:'Scheduled',closedAt:'',closedReason:''}:collection==='surveys'?{status:'Scheduled',closedAt:'',closedReason:''}:{status:record.status==='Rejected'?'Draft':'Sent',closedAt:'',closedReason:''},record.id)}}let data={customerName:x.customerName.trim(),phone:x.phone.trim(),city:x.city.trim(),category:x.category,capacityKw:num(x.capacityKw),monthlyBill:num(x.monthlyBill),source:x.source,stage:x.stage,nextFollowUp:x.nextFollowUp,assignedTo,notes:x.notes,updatedAt:stamp()};if(!existing){data.createdAt=stamp();data.createdBy=uid()}const leadId=await writeRecord('leads',data,existing?.id);if(x.stage==='Won')await ensureProjectForWonLead(leadId,{...existing,...data,id:leadId});if(x.stage==='Lost'||x.stage==='Junk')await closeTerminalLead({...existing,...data,id:leadId},x.stage==='Lost'?'Lead marked Lost':'Lead marked Junk');if(existing&&assignedTo!==existing.assignedTo&&elevated()){for(let col of ['followups','quotations','installations','payments'])for(const rec of db[col].filter(r=>r.leadId===existing.id)){await writeRecord(col,{assignedTo},rec.id)}}},existing?{recordType:'sales',recordId:existing.id}:null)}
function formLead(prefix='',forWon=false){let choices=choiceLeads(forWon);return choices.length?select('leadId','Customer / lead',choices,prefix||choices[0].id):`<div class="info-note" style="grid-column:1/-1">${forWon?'Please mark a lead as Won before adding an installation.':'Create a lead first.'}</div>`}
function openFollowup(existing){let f=existing||{};let opts=choiceLeads();if(!opts.length){toast('Create a lead first.',true);goPage('leads');return}openModal(existing?'Update follow-up':'Schedule follow-up','Calls, WhatsApp, meetings and site visits',`${existing?`<div class="full">${esc(leadOf(f.leadId)?.customerName||'')}</div>`:formLead()}${select('type','Activity type',['Phone Call','WhatsApp','Site Visit','Customer Meeting','Email','Other'],f.type||'Phone Call')}${input('dueDate','Scheduled date',f.dueDate||today(),'date',true)}${select('status','Activity status',FOLLOWUP_STAGES,normalizeFollowupStatus(f.status||'Scheduled'))}${textarea('notes','Notes or next action',f.notes||'')}`,async x=>{
 let leadId=existing?.leadId||x.leadId,l=leadOf(leadId);if(terminalLeadStage(l.stage))throw Error('Terminal Lost or Junk leads cannot have new follow-up activity.');
 const d={leadId,assignedTo:l.assignedTo,type:x.type,dueDate:x.dueDate,status:x.status,notes:x.notes};if(!existing){d.createdAt=stamp();d.createdBy=uid()}
 await writeRecord('followups',d,existing?.id);
 if(x.status==='Scheduled'&&(!l.nextFollowUp||x.dueDate<l.nextFollowUp))await writeRecord('leads',{nextFollowUp:x.dueDate,updatedAt:stamp()},leadId);
 await syncLeadStatus(leadId);
},existing?{recordType:'followup',recordId:existing.id}:null)}
function centralSubsidyEstimate(capacity,category){if(category!=='Residential')return 0;return Math.min(78000,Math.max(0,Math.min(num(capacity),2)*30000+Math.max(0,Math.min(num(capacity)-2,1))*18000))}
function solarKitComponentSummary(item,index){return `${index+1}. ${item.description}${item.make?` · ${item.make}`:''}${item.capacity?` · ${item.capacity}`:''}${item.quantity?` · Qty ${item.quantity}`:''}${item.productWarranty?` · Product warranty: ${item.productWarranty}`:''}${item.performanceWarranty?` · Performance warranty: ${item.performanceWarranty}`:''}`}
function solarKitComponentPrintDescription(item,index){return `${index+1}. ${item.description}${item.make?` · ${item.make}`:''}${item.capacity?` · ${item.capacity}`:''}${item.productWarranty?` · Product warranty: ${item.productWarranty}`:''}${item.performanceWarranty?` · Performance warranty: ${item.performanceWarranty}`:''}`}
function openSolarKit(existing){
 if(!canManageSolarKits()){toast('Only a Business Owner or Manager can manage solar kits.',true);return}
 const kit=existing||{},blankItem=()=>({description:'',make:'',capacity:'',quantity:''}),items=Array.isArray(kit.items)?kit.items.map(item=>({description:item.description||'',make:item.make||'',capacity:item.capacity||'',quantity:solarKitQuantityLabel(item),scaleWithCapacity:item.scaleWithCapacity,wholeQuantity:item.wholeQuantity})):(existing?[blankItem()]:referenceSolarKitMaterials());
 const fields=`${input('name','Materials list name',kit.name||'','text',true)}${select('systemType','Solar type',['On-grid','Hybrid','Off-grid'],kit.systemType||'On-grid')}<div class="full"><div class="panel-title">Materials</div><p class="panel-subtitle">Maintain reusable material descriptions only. Configure capacity and customer selling price once in Solar Packages & Pricing.</p><input type="hidden" name="kitItems" value="${esc(JSON.stringify(items))}"><div class="solar-kit-table-wrap"><table class="solar-kit-entry"><thead><tr><th>S. No</th><th>Materials description</th><th>Make</th><th>Capacity</th><th>Qty</th></tr></thead><tbody data-solar-kit-items></tbody></table></div><button type="button" class="btn subtle" data-add-solar-kit-item>+ Add material</button></div>`;
 openModal(existing?'Update materials list':'Create materials list','Material lists do not store capacity pricing.',fields,async values=>{
  const parsedItems=JSON.parse(values.kitItems||'[]');
  if(!values.name.trim())throw Error('Enter a materials list name.');
  if(!parsedItems.length)throw Error('Add at least one material.');
  if(parsedItems.some(item=>!String(item.description||'').trim()))throw Error('Every component needs a materials description.');
  const data={...(existing?.defaultTemplateId?{defaultTemplateId:existing.defaultTemplateId}:{}),name:values.name.trim(),systemType:values.systemType,pricing:[],items:parsedItems.map(item=>{const component={description:String(item.description).trim(),make:String(item.make||'').trim(),capacity:String(item.capacity||'').trim(),quantity:String(item.quantity||'').trim()};if(typeof item.scaleWithCapacity==='boolean')component.scaleWithCapacity=item.scaleWithCapacity;if(typeof item.wholeQuantity==='boolean')component.wholeQuantity=item.wholeQuantity;return component}),materialsTemplateVersion:1,shared:true,updatedAt:stamp()};
  if(!existing){data.createdAt=stamp();data.createdBy=uid()}
  await writeRecord('solarKits',data,existing?.id)
 });
 const root=$('#modal-root'),itemField=root.querySelector('[name="kitItems"]'),list=root.querySelector('[data-solar-kit-items]'),renderItems=()=>{
  itemField.value=JSON.stringify(items);
  list.innerHTML=items.map((item,index)=>`<tr><td class="solar-kit-number">${index+1}<button class="cell-action solar-kit-remove" type="button" data-remove-solar-kit-item="${index}" aria-label="Remove item ${index+1}">×</button></td><td><input data-kit-index="${index}" data-kit-field="description" aria-label="Materials description ${index+1}" value="${esc(item.description)}" required></td><td><input data-kit-index="${index}" data-kit-field="make" aria-label="Make ${index+1}" value="${esc(item.make)}"></td><td><input data-kit-index="${index}" data-kit-field="capacity" aria-label="Capacity ${index+1}" value="${esc(item.capacity)}"></td><td><input data-kit-index="${index}" data-kit-field="quantity" aria-label="Qty ${index+1}" value="${esc(item.quantity)}"></td></tr>`).join('')
 };
 list.addEventListener('input',event=>{
  const control=event.target.closest('[data-kit-field]');if(!control)return;
  const item=items[Number(control.dataset.kitIndex)],field=control.dataset.kitField;
  item[field]=control.value;
  itemField.value=JSON.stringify(items)
 });
 list.addEventListener('click',event=>{const remove=event.target.closest('[data-remove-solar-kit-item]');if(!remove)return;items.splice(Number(remove.dataset.removeSolarKitItem),1);renderItems()});
 root.querySelector('[data-add-solar-kit-item]').addEventListener('click',()=>{items.push(blankItem());renderItems()});
 renderItems()
}
function activeQuotationConfigurations(collection,date=today()){return (db[collection]||[]).filter(record=>record.status==='Active'&&(!record.effectiveFrom||record.effectiveFrom<=date)&&(!record.effectiveTo||record.effectiveTo>=date))}
function isMeterQuantityUnit(value){return ['m','meter','meters','metre','metres','mtr'].includes(String(value||'').trim().toLowerCase().replace(/\./g,''))}
function calculateSolarPackageBomPrice(solarPackage,date=today(),pricing=solarPackage){
 const system=activeQuotationConfigurations('systemConfigurations',date).find(item=>item.id===solarPackage.systemConfigurationId);
 const structure=activeQuotationConfigurations('structureConfigurations',date).find(item=>item.id===solarPackage.structureConfigurationId);
 const template=activeQuotationConfigurations('bomTemplates',date).find(item=>item.id===solarPackage.bomTemplateId);
 if(!system||!structure||!template)throw Error('Automatic package pricing needs active system, structure and BOM records.');
 const materials=activeQuotationConfigurations('materialMaster',date),materialMap=new Map(materials.map(item=>[item.id,item]));
 const bom=buildConfiguredBom(template,system,materials,structure);
 const method=pricing?.pricingMethod||SOLAR_PACKAGE_PRICING_METHODS[0];
 const costBased=[SOLAR_PACKAGE_PRICING_METHODS[1],SOLAR_PACKAGE_PRICING_METHODS[2],SOLAR_PACKAGE_PRICING_METHODS[3],SOLAR_PACKAGE_PRICING_METHODS[4]].includes(method);
 const lines=bom.map(item=>{
  const material=materialMap.get(item.materialId);
  const unitCost=resolveMaterialUnitPrice({...material,customerUnitPrice:material?.purchaseCost||0,customerPriceSlabs:[]},item.quantity);
  if(costBased&&unitCost<=0)throw Error(`Enter a positive purchase cost for ${item.description} before using cost-based package pricing.`);
  return {description:item.description,quantity:item.quantity,unitCost,unitSellingPrice:item.customerUnitPrice};
 });
 if(pricing?.allowBelowCost===true&&!String(pricing.belowCostReason||'').trim())throw Error('An approved below-cost price needs a reason.');
 const capacityBasis=pricing?.capacityBasis||'nominal-ac';
 const capacityKw=capacityBasis==='installed-dc'?num(system.actualSolarCapacityKw):num(system.nominalCapacityKw);
 const methods={
  [SOLAR_PACKAGE_PRICING_METHODS[0]]:'material-selling-prices',
  [SOLAR_PACKAGE_PRICING_METHODS[1]]:'cost-plus-markup',
  [SOLAR_PACKAGE_PRICING_METHODS[2]]:'target-gross-margin',
  [SOLAR_PACKAGE_PRICING_METHODS[3]]:'fixed-package-price',
  [SOLAR_PACKAGE_PRICING_METHODS[4]]:'per-kw'
 };
 return calculateQuotationPricing({
  pricingMethod:methods[method],
  lines,
  markupPercent:pricing?.markupPercent,
  marginPercent:pricing?.marginPercent,
  fixedPrice:pricing?.customerSellingPrice,
  capacityKw,
  ratePerKw:pricing?.ratePerKw,
  allowBelowCost:pricing?.allowBelowCost===true
 }).grossSellingPrice
}
function activeSolarPackages(date=today()){
 const packages=activeQuotationConfigurations('solarPackages',date).flatMap(item=>{
  if([SOLAR_PACKAGE_PRICING_METHODS[0],SOLAR_PACKAGE_PRICING_METHODS[1],SOLAR_PACKAGE_PRICING_METHODS[2],SOLAR_PACKAGE_PRICING_METHODS[4]].includes(item.pricingMethod)){
   try{return [{...item,customerSellingPrice:calculateSolarPackageBomPrice(item,date)}]}
   catch(error){console.warn(`Ignoring solar package "${item.name}" with an invalid automatic BOM price: ${error.message||error}`);return []}
  }
  if(num(item.customerSellingPrice)>0)return [item];
  const book=db.customerPriceBooks.find(price=>price.id===item.customerPriceBookId),system=db.systemConfigurations.find(config=>config.id===item.systemConfigurationId);
  if(!book||!system){console.warn(`Ignoring solar package "${item.name}" because its legacy price or system is missing.`);return []}
  try{
   const {amount}=resolveCustomerPrice([book],{...item,actualSolarCapacityKw:num(system.actualSolarCapacityKw)},date);
   return [{...item,customerSellingPrice:amount,gstProfileId:book.gstProfileId,gstInclusion:book.gstInclusion||'Exclusive'}];
  }catch(error){console.warn(`Ignoring solar package "${item.name}" with an invalid legacy price: ${error.message||error}`);return []}
 });
 const linkedPriceBooks=new Set(packages.map(item=>item.customerPriceBookId).filter(Boolean));
 const packageKeys=new Set(packages.map(item=>[item.kitCategoryId,item.systemConfigurationId,item.structureConfigurationId].join('|')));
 const derived=(db.customerPriceBooks||[]).filter(book=>book.status==='Active'&&(!book.effectiveFrom||book.effectiveFrom<=date)&&(!book.effectiveTo||book.effectiveTo>=date)&&!linkedPriceBooks.has(book.id)&&!packageKeys.has([book.kitCategoryId,book.systemConfigurationId,book.structureConfigurationId].join('|'))).flatMap(book=>{
  const category=activeQuotationConfigurations('kitCategories',date).find(item=>item.id===book.kitCategoryId),system=activeQuotationConfigurations('systemConfigurations',date).find(item=>item.id===book.systemConfigurationId),structure=activeQuotationConfigurations('structureConfigurations',date).find(item=>item.id===book.structureConfigurationId);
  if(!category||!system||!structure)return [];
  const selection={kitCategoryId:category.id,systemConfigurationId:system.id,systemType:system.systemType,panelClassification:system.panelClassification,phase:system.phase,batteryConfiguration:book.batteryConfiguration||batteryConfigurationForSystem(system),structureConfigurationId:structure.id,supplyScope:structure.supplyScope};
  const template=matchingBomTemplates(selection).find(item=>item.status==='Active');
  if(!template)return [];
  try{
   const {amount}=resolveCustomerPrice([book],{...selection,actualSolarCapacityKw:num(system.actualSolarCapacityKw)},date);
   return [{id:`auto-${book.id}`,name:`${category.name} · ${system.nominalCapacityKw} kW ${system.systemType} · ${structure.name}`,kitCategoryId:category.id,systemConfigurationId:system.id,structureConfigurationId:structure.id,bomTemplateId:template.id,customerPriceBookId:book.id,systemType:system.systemType,nominalCapacityKw:num(system.nominalCapacityKw),actualSolarCapacityKw:num(system.actualSolarCapacityKw),panelClassification:system.panelClassification,phase:system.phase,batteryConfiguration:selection.batteryConfiguration,structureName:structure.name,supplyScope:structure.supplyScope,customerSellingPrice:amount,gstProfileId:book.gstProfileId,gstInclusion:book.gstInclusion||'Exclusive',status:'Active',effectiveFrom:book.effectiveFrom||'',effectiveTo:book.effectiveTo||'',generatedFromLegacyConfiguration:true}];
  }catch(error){console.warn(`Ignoring invalid legacy customer price "${book.name}": ${error.message||error}`);return []}
 });
 return [...packages,...derived]
}
function batteryConfigurationForSystem(system){return system?.batteryConfiguration||(system?.batteryQuantity?`${system.batteryVoltage} V ${system.batteryCapacityAh} Ah × ${system.batteryQuantity}`:'')}
function matchingBomTemplates(selection){const keys=['kitCategoryId','systemConfigurationId','systemType','panelClassification','phase','structureConfigurationId','supplyScope','batteryConfiguration'];return activeQuotationConfigurations('bomTemplates').filter(template=>keys.every(key=>String(template[key]||'')===String(selection[key]||'')))}
function buildConfiguredQuote(values,lead,userQuantities={}){
 const solarPackage=values.solarPackageId?activeSolarPackages().find(item=>item.id===values.solarPackageId):null;
 if(values.solarPackageId&&!solarPackage)throw Error('The selected solar package is no longer active. Choose another package.');
 const config=solarPackage?{...values,kitCategoryId:solarPackage.kitCategoryId,systemConfigurationId:solarPackage.systemConfigurationId,structureConfigurationId:solarPackage.structureConfigurationId,bomTemplateId:solarPackage.bomTemplateId,systemType:solarPackage.systemType,batteryConfiguration:solarPackage.batteryConfiguration||values.batteryConfiguration}:values;
 const system=activeQuotationConfigurations('systemConfigurations').find(item=>item.id===config.systemConfigurationId);
 const category=activeQuotationConfigurations('kitCategories').find(item=>item.id===config.kitCategoryId);
 const structure=activeQuotationConfigurations('structureConfigurations').find(item=>item.id===config.structureConfigurationId);
 if(!system||!category||!structure)throw Error('Select an active kit category, system configuration and mounting structure / supply scope.');
 if(system.systemType!==config.systemType)throw Error('The system configuration does not match the selected system type.');
 if(system.panelClassification!==config.panelClassification)throw Error('The system configuration does not match the selected panel classification.');
 if(system.phase!==config.phase)throw Error('The system configuration does not match the selected phase.');
 const selection={kitCategoryId:category.id,systemConfigurationId:system.id,systemType:system.systemType,nominalCapacityKw:num(system.nominalCapacityKw),panelClassification:system.panelClassification,phase:system.phase,batteryConfiguration:String(config.batteryConfiguration||''),structureConfigurationId:structure.id,supplyScope:structure.supplyScope,actualSolarCapacityKw:num(system.actualSolarCapacityKw)};
 if(system.systemType==='On-grid'&&selection.batteryConfiguration)throw Error('On-grid-only systems cannot use a battery configuration.');
 const templates=matchingBomTemplates(selection);
 const template=templates.find(item=>item.id===config.bomTemplateId)||(config.allowMatchingBomFallback?templates[0]:null);
 if(!template)throw Error(templates.length?'Select an active BOM matching this complete configuration.':'No active BOM matches this complete configuration.');
 if(!solarPackage)throw Error('Select an active Solar Package & Pricing entry for this capacity and configuration.');
 const {amount}=resolveSolarPackagePrice(solarPackage,selection,today());
 const gstProfile=activeQuotationConfigurations('gstProfiles').find(item=>item.id===solarPackage.gstProfileId);
 if(!gstProfile)throw Error('The solar package refers to a GST profile that is not active.');
 const discount=num(values.discountAmount);
 if(discount<0||discount>amount)throw Error('Discount must be non-negative and cannot exceed the configured customer price.');
 if(discount>0&&(!businessManager()||!String(values.discountReason||'').trim()))throw Error('Only a Business Owner may apply a discount, and an audited reason is required.');
 const upgrades=(values.optionalUpgradeIds||[]).map(id=>activeQuotationConfigurations('optionalUpgrades').find(item=>item.id===id)).filter(Boolean);
 if(upgrades.some(item=>Array.isArray(item.compatibleConfigurations)&&item.compatibleConfigurations.length&&!item.compatibleConfigurations.includes(system.id)))throw Error('One or more selected upgrades are incompatible with this system configuration.');
 const baseTax=calculateConfiguredTax(amount-discount,gstProfile,solarPackage.gstInclusion==='Inclusive');
 const upgradeTax=upgrades.map(item=>calculateConfiguredTax(num(item.customerUnitPrice)*Math.max(1,num(item.quantity)||1),{allocations:[{name:item.name,allocationPercent:100,gstRate:num(item.gstRate)}]},false)).reduce((total,current)=>({
  taxableValue:total.taxableValue+current.taxableValue,taxAmount:total.taxAmount+current.taxAmount,
  total:total.total+current.total,components:[...total.components,...current.components]
 }),{taxableValue:0,taxAmount:0,total:0,components:[]});
 const upgradeAmount=upgradeTax.taxableValue;
 const taxableValue=baseTax.taxableValue+upgradeTax.taxableValue,taxAmount=baseTax.taxAmount+upgradeTax.taxAmount;
 const tax={taxableValue,effectiveRate:taxableValue?taxAmount/taxableValue*100:baseTax.effectiveRate,taxAmount,total:baseTax.total+upgradeTax.total,components:[...baseTax.components,...upgradeTax.components]};
 const bom=buildConfiguredBom(template,system,activeQuotationConfigurations('materialMaster'),structure,userQuantities);
 for(const upgrade of upgrades)if(upgrade.replacesComponentId){
  const componentIndex=bom.findIndex(item=>item.materialId===upgrade.replacesComponentId);
  if(componentIndex<0)throw Error(`Upgrade ${upgrade.name} replaces a BOM material that is not included in this package.`);
  bom.splice(componentIndex,1)
 }
 bom.push(...upgrades.map(item=>({materialId:item.id,description:item.name,make:'Optional upgrade',capacity:'',quantity:Math.max(1,num(item.quantity)||1),uom:item.uom||'unit',customerUnitPrice:num(item.customerUnitPrice),displayOrder:Number.MAX_SAFE_INTEGER})));
 const subsidy=calculateConfiguredSubsidy(activeQuotationConfigurations('subsidyConfigurations'),selection,lead.category,values.customerState||'',today());
 return {
  selection,system,category,structure,template,gstProfile,solarPackage,
  configuredPrice:amount,upgradeAmount,upgrades,discountAmount:discount,discountReason:String(values.discountReason||'').trim(),
  tax,bom,subsidy
 };
}
function openQuote(existing,revision=false,initialValues=null){
 if(!featurePageAllowed('quotations')){toast('Quotation features are no longer available.',true);return}
 if(existing&&!revision&&existing.status!=='Draft'){toast('Sent or accepted quotations are immutable. Create a revision to make changes.',true);return}
 const q=revision?{...existing,status:'Draft',validUntil:isoOffset(30)}:existing||initialValues||{},choices=db.catalog.map(item=>({id:item.id,name:item.name})),activeQuotationTemplates=activeQuotationConfigurations('quotationTemplates'),quotationTemplate=activeQuotationTemplates.find(item=>item.id===q.quotationTemplateId)||(!existing?activeQuotationTemplates[0]:null),defaults=existing?{}:{...DEFAULT_QUOTATION_TERMS,...quotationTemplate,...db.workspace?.quotationDefaults};
 const selectedUpgradeIds=q.optionalUpgradeIds||[],upgradeChoices=activeQuotationConfigurations('optionalUpgrades'),activePaymentTemplates=activeQuotationConfigurations('paymentTemplates'),paymentTemplateChoices=[{id:'',name:'No payment milestone template'},...activePaymentTemplates.map(item=>({id:item.id,name:item.name}))],quotationTemplateChoices=[{id:'',name:'No quotation template'},...activeQuotationTemplates.map(item=>({id:item.id,name:item.name}))];
 if(!visible(db.leads).length){toast('Create a lead first.',true);return}
 const lead=leadOf(q.leadId),leadChoices=choiceLeads();if(q.leadId&&!leadChoices.some(item=>item.id===q.leadId))leadChoices.unshift({id:q.leadId,name:lead?.customerName||'Current lead'});
 const defaultLead=lead||leadOf(leadChoices[0]?.id),systems=activeQuotationConfigurations('systemConfigurations'),categories=activeQuotationConfigurations('kitCategories'),structures=activeQuotationConfigurations('structureConfigurations'),solarPackages=activeSolarPackages(),selectedSolarPackage=solarPackages.find(item=>item.id===q.solarPackageId)||solarPackages.find(item=>item.kitCategoryId===q.kitCategoryId&&item.systemConfigurationId===q.systemConfigurationId&&item.structureConfigurationId===q.structureConfigurationId)||(!existing?solarPackages[0]:null),systemType=selectedSolarPackage?.systemType||q.systemType||'On-grid',selectedCategory=categories.find(item=>item.id===(selectedSolarPackage?.kitCategoryId||q.kitCategoryId))||categories[0],selectedSystem=systems.find(item=>item.id===(selectedSolarPackage?.systemConfigurationId||q.systemConfigurationId))||systems.find(item=>item.systemType===systemType&&Math.abs(num(item.actualSolarCapacityKw)-num(q.capacityKw||defaultLead?.capacityKw))<0.005)||systems.find(item=>item.systemType===systemType),selectedStructure=structures.find(item=>item.id===(selectedSolarPackage?.structureConfigurationId||q.structureConfigurationId))||structures[0],panelClassification=q.panelClassification||selectedSystem?.panelClassification||'',phase=q.phase||selectedSystem?.phase||'',batteryConfiguration=selectedSolarPackage?.batteryConfiguration||q.batteryConfiguration||batteryConfigurationForSystem(selectedSystem),defaultCapacity=selectedSystem?.actualSolarCapacityKw||q.capacityKw||defaultLead?.capacityKw||'',systemOptions=systems.filter(item=>item.systemType===systemType).map(item=>({id:item.id,name:item.name})),systemTypeOptions=[...new Set([...systems.map(item=>item.systemType),systemType])],structureOptions=[{id:'',name:'Select supply scope / structure'},...structures.map(item=>({id:item.id,name:`${item.name} · ${item.supplyScope}`}))],selection={kitCategoryId:selectedCategory?.id||'',systemConfigurationId:selectedSystem?.id||'',systemType,panelClassification,phase,batteryConfiguration,structureConfigurationId:selectedStructure?.id||'',supplyScope:selectedStructure?.supplyScope||''},bomOptions=matchingBomTemplates(selection).map(item=>({id:item.id,name:item.name})),bomSelection=selectedSolarPackage?.bomTemplateId||q.bomTemplateId||bomOptions[0]?.id||'',paymentTemplateId=q.paymentTemplateId||quotationTemplate?.paymentTemplateId||activePaymentTemplates[0]?.id||'';
 const primaryCategoryId=selectedSolarPackage?.kitCategoryId||q.kitCategoryId||selectedCategory?.id||'';
 const packageChoices=solarPackages.map(item=>({id:item.id,name:`${item.name} · ${money(item.customerSellingPrice)}`}));
 const upgradeOptionsMarkup=upgradeChoices.map(item=>`<label class="inline-choice"><input type="checkbox" name="optionalUpgradeId" value="${esc(item.id)}" ${selectedUpgradeIds.includes(item.id)?'checked':''}><span>${esc(item.name)}</span></label>`).join('');
 const initialLines=(q.lineItems||((q.productName||q.price)?[{productId:q.productId||'',productName:q.productName||q.systemType||'Solar project item',quantity:num(q.quantity)||1,unit:q.unit||'',unitPrice:num(q.unitPrice??q.taxableValue??q.price)}]:[])).map(item=>({...item,productId:item.productId||'',productName:item.productName||item.description||'Solar project item',quantity:num(item.quantity)||1,unit:item.unit||'',unitPrice:num(item.unitPrice??item.taxableValue??item.price),components:Array.isArray(item.components)?item.components:undefined}));
 const savedPriceOverride=q.configurationSnapshot?.priceOverride;
 const fields=`
  <div class="quote-workflow-step" data-quote-step="1">
   <div class="full quote-step-heading"><span>01</span><div><strong>Customer & package</strong><small>Choose the customer lead and a configured solar package.</small></div></div>
   ${select('leadId','Select Lead',leadChoices,q.leadId||leadChoices[0]?.id||'')}
   ${select('solarPackageId','Solar package and customer price',packageChoices,selectedSolarPackage?.id||'',true)}
  </div>
  <div class="quote-workflow-step hidden" data-quote-step="2">
   <div class="full quote-step-heading"><span>02</span><div><strong>System & bill of materials</strong><small>Confirm the capacity, supply scope, BOM and optional upgrades.</small></div></div>
   ${select('kitCategoryId','Solar kit category',categories.map(item=>({id:item.id,name:item.name})),primaryCategoryId,true)}
   ${select('systemType','System type',systemTypeOptions,systemType,true)}
   ${select('systemConfigurationId','System Capacity (kWp)',[{id:'',name:'Select a system capacity'},...systemOptions],selectedSystem?.id||'',true)}
   ${select('structureConfigurationId','Supply scope / mounting structure',structureOptions,selectedStructure?.id||'',true)}
   <div class="full${batteryConfiguration?'':' hidden'}" data-battery-configuration>${input('batteryConfiguration','Battery configuration (if applicable)',batteryConfiguration,'text',false,'readonly')}</div>
   ${select('bomTemplateId','Bill of Materials template',[{id:'',name:bomOptions.length?'Select active BOM template':'No active BOM matches this selection'},...bomOptions],bomSelection,true)}
   <div class="full"><div class="panel-title">Package preview</div><div class="info-note" data-configured-quote-preview>Select an active package to load its BOM, selling price, tax and subsidy estimate.</div></div>
   ${upgradeChoices.length?`<div class="full"><div class="panel-title">Optional upgrades</div><div class="quote-option-list">${upgradeOptionsMarkup}</div></div>`:''}
  </div>
  <div class="quote-workflow-step hidden" data-quote-step="3">
   <div class="full quote-step-heading"><span>03</span><div><strong>Commercial review & generate</strong><small>Review the customer price, terms, tax and payment milestones.</small></div></div>
   ${input('quotationPrice','Quotation price (₹)',savedPriceOverride?.amount??'','number',true,'min="0.01" step="0.01"')}
   ${input('priceOverrideReason','Price override reason',savedPriceOverride?.reason||'','text',false,'maxlength="500"')}
   <div class="full muted-small">The configured package price includes its saved BOM, tax and subsidy settings. Restricted price overrides require a reason and Business Owner approval before the quotation can be shared.</div>
   ${businessManager()?`${input('discountAmount','Authorized discount (₹)',q.discountAmount||0,'number',false,'min="0" step="0.01"')}${input('discountReason','Discount reason',q.discountReason||'','text',false,'maxlength="500"')}`:''}
   ${select('quotationTemplateId','Quotation template',quotationTemplateChoices,q.quotationTemplateId||quotationTemplate?.id||'',false)}
   ${select('paymentTemplateId','Payment milestone template',paymentTemplateChoices,paymentTemplateId,false)}
   ${input('customerState','Customer state (for subsidy eligibility)',q.customerState||'')}
   ${textarea('customerScope','Customer-specific scope / responsibilities',q.customerScope??defaults.customerScope??'')}
   ${textarea('notes','Scope / inclusions and customer-specific adjustments',q.notes??defaults.scopeInclusions??'')}
  </div>
  <div class="full quote-step-controls"><button class="btn subtle" type="button" data-quote-step-previous>← Back</button><span data-quote-step-label>Step 1 of 3</span><button class="btn primary" type="button" data-quote-step-next>Continue →</button></div>
  <div class="full hidden" aria-hidden="true">
   ${input('panelClassification','',panelClassification,'hidden')}
   ${input('phase','',phase,'hidden')}
   ${input('capacityKw','',defaultCapacity,'hidden')}
   ${input('bomUserQuantities','',JSON.stringify(q.bomUserQuantities||{}),'hidden')}
   ${input('configurationSnapshot','',JSON.stringify(q.configurationSnapshot||''),'hidden')}
   ${select('quoteProductPick','',[{id:'',name:'Select catalog product'},...choices],'',false)}
   ${input('quoteQuantity','',1,'number',false,'min="0.01" step="0.01"')}
   <button type="button" data-quote-add></button>
   <input type="hidden" name="lineItems" value="${esc(JSON.stringify(initialLines))}"><div data-quote-lines></div>
   ${input('centralSubsidy','',q.centralSubsidy??(existing?0:centralSubsidyEstimate(defaultCapacity,defaultLead?.category)),'number',false,'min="0" step="1"')}
   ${input('stateSubsidy','',q.stateSubsidy||0,'number',false,'min="0" step="1"')}
   ${select('taxMode','',['CGST + SGST','IGST'],q.taxMode||((db.invoiceSettings?.taxMode||'split')==='igst'?'IGST':'CGST + SGST'),false)}
   ${select('contractBasis','',['GST inclusive','GST exclusive'],q.contractBasis||'GST inclusive',false)}
   ${input('initialDepositPercent','',q.initialDepositPercent??20,'number',false,'min="0" max="100" step="0.1"')}
   ${input('validUntil','',q.validUntil||(existing?'':isoOffset(num(quotationTemplate?.validityDays)||30)),'date')}
   ${textarea('termsAndConditions','',q.termsAndConditions??defaults.termsAndConditions??'')}
   ${textarea('paymentTerms','',q.paymentTerms??defaults.paymentTerms??'')}
   ${textarea('companyScope','',q.companyScope??defaults.companyScope??'')}
   ${textarea('exclusions','',q.exclusions??defaults.exclusions??'')}
   ${textarea('warranty','',q.warranty??defaults.warranty??'')}
   ${textarea('bankDetails','',q.bankDetails??defaults.bankDetails??'')}
   ${input('authorizedSignatory','',q.authorizedSignatory??defaults.authorizedSignatory??'')}
  </div>`;
 const root=$('#modal-root');
 openModal(revision?'Create quotation revision':existing?'Edit quotation':'Create solar quotation','Choose the system configuration and options for your quotation.',fields,async x=>{
  const leadId=x.leadId||existing?.leadId,l=leadOf(leadId),lineItems=JSON.parse(x.lineItems||'[]');
  if(!l)throw Error('Select a valid customer lead before saving the quotation.');
  x.optionalUpgradeIds=[...root.querySelectorAll('[name="optionalUpgradeId"]:checked')].map(control=>control.value);
  let configured=null;
  if(x.systemConfigurationId){
   configured=buildConfiguredQuote(x,l,JSON.parse(x.bomUserQuantities||'{}'));
   const overridePrice=num(x.quotationPrice);
   if(overridePrice<=0)throw Error('Enter a positive quotation price.');
   const priceOverride=Math.abs(overridePrice-configured.tax.total)>0.01;
   const overrideReason=String(x.priceOverrideReason||'').trim();
   if(priceOverride&&!overrideReason)throw Error('Changing the configured package price requires an override reason.');
   const overrideTaxable=priceOverride?overridePrice/(1+configured.tax.effectiveRate/100):configured.tax.taxableValue;
   const packageItem={configurationPackage:true,productName:`${configured.category.name} · ${configured.system.name} · ${configured.structure.name}`,quantity:1,unit:'package',unitPrice:overrideTaxable,gstProfileId:configured.gstProfile.id,gstRate:configured.tax.effectiveRate,components:configured.bom};
   lineItems.splice(0,lineItems.length,packageItem,...lineItems.filter(item=>!item.configurationPackage));
  }else if(lineItems.some(item=>item.configurationPackage))throw Error('Choose a configured system capacity before saving the package quotation.');
  if(!lineItems.length)throw Error('Add at least one product or service to the quotation.');
  if(lineItems.some(item=>!String(item.productName||'').trim()||num(item.quantity)<=0||num(item.unitPrice)<0))throw Error('Each quotation item needs a description, positive quantity and non-negative rate.');
  let taxableValue,gstRate,gstAmount,price,gstBreakdown;
  if(configured){
   const extraValue=lineItems.filter(item=>!item.configurationPackage).reduce((sum,item)=>sum+num(item.quantity)*num(item.unitPrice),0),extraTax=calculateConfiguredTax(extraValue,configured.gstProfile,false);
   const overridePrice=num(x.quotationPrice);
   const priceOverridden=Math.abs(overridePrice-configured.tax.total)>0.01,overrideTaxable=priceOverridden?overridePrice/(1+configured.tax.effectiveRate/100):configured.tax.taxableValue;
   taxableValue=overrideTaxable+extraTax.taxableValue;
   gstAmount=(priceOverridden?overridePrice-overrideTaxable:configured.tax.taxAmount)+extraTax.taxAmount;
   price=(priceOverridden?overridePrice:configured.tax.total)+extraTax.total;
   gstRate=Math.round(((taxableValue?gstAmount/taxableValue*100:configured.tax.effectiveRate)+Number.EPSILON)*100)/100;
   gstBreakdown=[...(priceOverridden?[{
    name:'Authorized package price override',
    allocationPercent:100,
    gstRate:configured.tax.effectiveRate,
    taxableValue:overrideTaxable,
    taxAmount:overridePrice-overrideTaxable,
   }]:configured.tax.components),...extraTax.components].filter(component=>component.taxableValue>0);
  }else{
   const totals=calculateSolarQuoteTotals(lineItems,DEFAULT_GST_RATE);
   ({taxableValue,gstRate,gstAmount,price}=totals);gstBreakdown=totals.gstBreakdown||[];
  }
  const centralSubsidy=configured?configured.subsidy.amount:num(x.centralSubsidy),stateSubsidy=configured?0:num(x.stateSubsidy);
  if(!configured&&num(x.discountAmount)>0)throw Error('Discounts require a configured solar package so they can be validated and audited.');
  const quotationTemplate=activeQuotationTemplates.find(item=>item.id===x.quotationTemplateId);
  if(x.quotationTemplateId&&!quotationTemplate)throw Error('The selected quotation template is no longer active.');
  const paymentTemplate=activePaymentTemplates.find(item=>item.id===x.paymentTemplateId);
  if(x.paymentTemplateId&&!paymentTemplate)throw Error('The selected payment milestone template is no longer active.');
  if(paymentTemplate)validateMilestones(paymentTemplate.milestones);
  let allocatedMilestones=0;
  const paymentPlan=(paymentTemplate?.milestones||[]).map((milestone,index,array)=>{
   const amount=index===array.length-1?Math.round((price-allocatedMilestones+Number.EPSILON)*100)/100:Math.round((price*num(milestone.percent)/100+Number.EPSILON)*100)/100;
   allocatedMilestones+=amount;
   return {name:milestone.name,percent:num(milestone.percent),amount}
  });
  const comparisonOptions=[];
  const depositPercent=num(x.initialDepositPercent);if(depositPercent<0||depositPercent>100)throw Error('Initial deposit must be between 0% and 100%.');
  const priceOverride=configured&&Math.abs(num(x.quotationPrice)-configured.tax.total)>0.01?{amount:num(x.quotationPrice),reason:String(x.priceOverrideReason||'').trim(),approvalStatus:businessManager()?'Approved':'Pending',...(businessManager()?{authorizedBy:uid(),authorizedAt:stamp()}:{submittedBy:uid(),submittedAt:stamp()})}:null;
  const quotationStatus=priceOverride&&!businessManager()?'Pending Approval':'Draft';
  const data={leadId,assignedTo:l.assignedTo,lineItems,solarPackageId:configured?.solarPackage?.id||x.solarPackageId||'',quotationTemplateId:quotationTemplate?.id||'',productId:lineItems[0].productId||'',productName:lineItems.length===1?lineItems[0].productName:`${lineItems.length} quotation items`,quantity:lineItems.reduce((sum,item)=>sum+num(item.quantity),0),unitPrice:lineItems[0].unitPrice,taxableValue,gstRate,gstAmount,cgstAmount:x.taxMode==='IGST'?0:gstAmount/2,sgstAmount:x.taxMode==='IGST'?0:gstAmount/2,igstAmount:x.taxMode==='IGST'?gstAmount:0,gstBreakdown,centralSubsidy,stateSubsidy,customerPayable:price,effectiveInvestment:Math.max(0,price-centralSubsidy-stateSubsidy),discountAmount:configured?.discountAmount||0,discountReason:configured?.discountReason||'',configurationSnapshot:configured?{solarPackage:configured.solarPackage,category:configured.category,system:configured.system,structure:configured.structure,selection:configured.selection,bomTemplate:configured.template,materials:configured.bom,upgrades:configured.upgrades,gstProfile:configured.gstProfile,tax:configured.tax,subsidy:configured.subsidy,quotationTemplate,paymentTemplate,paymentPlan,discountAmount:configured.discountAmount,discountReason:configured.discountReason,priceOverride,snapshotAt:stamp()}:JSON.parse(x.configurationSnapshot||'""')||null,kitCategoryId:configured?.category.id||x.kitCategoryId||'',systemConfigurationId:configured?.system.id||x.systemConfigurationId||'',panelClassification:configured?.system.panelClassification||x.panelClassification||'',phase:configured?.system.phase||x.phase||'',structureConfigurationId:configured?.structure.id||x.structureConfigurationId||'',supplyScope:configured?.structure.supplyScope||x.supplyScope||'',batteryConfiguration:x.batteryConfiguration||'',bomTemplateId:configured?.template.id||x.bomTemplateId||'',bomUserQuantities:JSON.parse(x.bomUserQuantities||'{}'),optionalUpgradeIds:x.optionalUpgradeIds,quoteMode:x.quoteMode,comparisonOptions,paymentTemplateId:paymentTemplate?.id||'',paymentPlan,customerState:x.customerState||'',taxMode:x.taxMode,contractBasis:x.contractBasis,initialDepositPercent:depositPercent,systemType:configured?.system.systemType||x.systemType,capacityKw:num(configured?.system.actualSolarCapacityKw||x.capacityKw),price,status:quotationStatus,validUntil:x.validUntil,notes:x.notes,termsAndConditions:x.termsAndConditions,paymentTerms:x.paymentTerms,customerScope:x.customerScope,companyScope:x.companyScope,exclusions:x.exclusions,warranty:x.warranty,bankDetails:x.bankDetails,authorizedSignatory:x.authorizedSignatory,companyProfileSnapshot:existing?.companyProfileSnapshot||{companyName:db.workspace?.name||companyName(),...(db.workspace?.companyProfile||{})},updatedAt:stamp()};
  if(!existing||revision){data.createdBy=uid();data.createdAt=stamp();data.version=revision?num(existing.version||1)+1:1}
  if(revision)data.revisionOf=existing.id;
  const quoteId=await writeRecord('quotations',data,revision?'':existing?.id);
  if(revision)await transitionQuotation(existing,'Revised',`Superseded by quotation version ${num(data.version)}.`);
  else await syncLeadStatus(leadId);
  if(data.status!=='Pending Approval')setTimeout(()=>printQuote(quoteId),0);
 },existing&&!revision?{recordType:'quotation',recordId:existing.id}:null,'Generate Quotation →')
 const form=root.querySelector('#modal-form'),stepPanels=[...root.querySelectorAll('[data-quote-step]')],previousButton=root.querySelector('[data-quote-step-previous]'),nextButton=root.querySelector('[data-quote-step-next]'),saveButton=root.querySelector('#save-modal'),stepLabel=root.querySelector('[data-quote-step-label]');
 let activeStep=1;
 form.noValidate=true;
 stepPanels.forEach(panel=>panel.querySelectorAll('input,select,textarea').forEach(control=>{control.dataset.stepRequired=control.required?'true':'false'}));
 const showStep=step=>{
  activeStep=step;
  stepPanels.forEach(panel=>{
   const visible=Number(panel.dataset.quoteStep)===step;panel.classList.toggle('hidden',!visible);
   panel.querySelectorAll('input,select,textarea').forEach(control=>{control.required=visible&&control.dataset.stepRequired==='true'})
  });
  previousButton.disabled=step===1;nextButton.classList.toggle('hidden',step===3);saveButton.classList.toggle('hidden',step!==3);stepLabel.textContent=`Step ${step} of 3`
 };
 nextButton.addEventListener('click',()=>{
  const panel=stepPanels.find(item=>Number(item.dataset.quoteStep)===activeStep),invalid=panel.querySelector('input:invalid,select:invalid,textarea:invalid');
  if(invalid){invalid.reportValidity();return}
  showStep(Math.min(3,activeStep+1))
 });
 previousButton.addEventListener('click',()=>showStep(Math.max(1,activeStep-1)));
 showStep(1)
}
function openDocumentUploadModal(item){
 const documentType=(db.documentationTypes||[]).find(type=>type.id===item.documentTypeId);
 if(!documentType){toast('Document type is missing or archived.',true);return}
 openModal(`Upload · ${documentType.name}`,'Private document upload. Live storage integration is required before production use.',`
 <div class="full info-note">Allowed: ${(documentType.allowedMimeTypes?.length?documentType.allowedMimeTypes:DEFAULT_ALLOWED_MIME_TYPES).join(', ')}. Maximum ${Math.round(num(documentType.maxBytes||DEFAULT_MAX_DOCUMENT_BYTES)/1048576)} MB.</div>
 <label class="full">File<input name="file" type="file" required accept="${esc((documentType.allowedMimeTypes||DEFAULT_ALLOWED_MIME_TYPES).join(','))}"></label>
 ${textarea('notes','Upload notes')}
 `,async values=>{
  if(!isDemo)throw Error('Live private object storage is not configured. Configure a trusted upload, scan and signed-download service before uploading.');
  const file=values.file;
  if(!(file instanceof File))throw Error('Choose a file.');
  const grant=initiateDocumentUpload(documentType,{filename:file.name,size:file.size,mime:file.type},tenantId(),uid(),DEFAULT_MAX_DOCUMENT_BYTES);
  db.uploadGrants.push({...grant,itemId:item.id,notes:String(values.notes||'').trim(),storageStatus:'PENDING'});
  const buffer=await file.arrayBuffer();
  const bytes=new Uint8Array(buffer);
  validateActualFileSignature(bytes,file.type);
  const sha256=await sha256Hex(buffer);
  const priorCurrent=(db.documentVersions||[]).filter(row=>row.itemId===item.id&&row.current).sort((a,b)=>num(b.versionNo)-num(a.versionNo))[0]||null;
  for(const existing of (db.documentVersions||[]).filter(row=>row.itemId===item.id&&row.current))existing.current=false;
  let version=finalizeDocumentVersion({...grant,status:'PENDING'},file.type,file.size,sha256,(db.documentVersions||[]).filter(row=>row.itemId===item.id));
  if(priorCurrent)version.supersedesId=priorCurrent.id;
  version={...version,itemId:item.id,attachmentGroupId:`AG-${item.id}`,current:true};
  version=applyScanResult(version,'CLEAN');
  db.documentVersions.push(version);
  const updated=transitionChecklistItem(item, item.status==='VERIFIED'?'REPLACE':'UPLOAD',{expectedVersion:item.version});
  updated.status=item.ruleSnapshot?.reviewRequired===false?'VERIFIED':'UNDER_REVIEW';
  updated.attachments=[...(item.attachments||[]),{versionId:version.id,filename:version.originalFilename,sha256:version.sha256,scanStatus:'CLEAN'}];
  updated.updatedAt=stamp();updated.updatedBy=uid();Object.assign(item,updated);
  await createHistory({recordType:'project',recordId:item.checklistId,event:'Document uploaded',comment:`${documentType.name}: clean scan; awaiting review`});
  saveDemo();
  toast('Upload finalized and clean-scan ready.');
 });
}
async function initializeProjectDocumentation(project, reconcile=false){
 if(!documentationEnabled())throw Error('Documentation configuration is disabled for this tenant.');
 const existing=(db.projectChecklists||[]).find(checklist=>checklist.projectId===project.id);
 if(existing&&!reconcile)return existing;
 const lead=leadOf(project.leadId)||{},survey=(db.surveys||[]).find(item=>item.leadId===project.leadId)||{};
 const quotation=(db.quotations||[]).find(item=>item.id===project.quotationId)||{};
 const resolution=resolveProjectChecklist(project,lead,survey,quotation,db.workflowTemplates||[],db.workflowRules||[],db.documentationTypes||[],new Date());
 const checklist={
  id:existing?.id||`CL-${project.id}`,
  tenantId:tenantId(),projectId:project.id,
  workflowVersionId:resolution.workflowVersionId,
  snapshotAttributes:resolution.snapshotAttributes,
  resolutionStatus:resolution.resolutionStatus,
  createdFromEvent:'PROJECT_CREATED',
  createdAt:existing?.createdAt||stamp(),updatedAt:stamp(),createdBy:existing?.createdBy||uid(),
  version:Number(existing?.version||1)+(reconcile?1:0)
 };
 const existingItems=(db.checklistItems||[]).filter(item=>item.checklistId===checklist.id);
 const preview=reconcileChecklistItems(existingItems,resolution.items);
 if(isDemo){
  const index=(db.projectChecklists||[]).findIndex(item=>item.projectId===project.id);
  if(index>=0)db.projectChecklists[index]=checklist;else db.projectChecklists.push(checklist);
  for(const removal of preview.removals){
   const row=(db.checklistItems||[]).find(item=>item.id===removal.id);
   if(row)Object.assign(row,{status:'NOT_APPLICABLE',superseded:true,updatedAt:stamp(),version:num(row.version||1)+1});
  }
  for(const item of [...preview.additions]){
   if(!(db.checklistItems||[]).some(row=>row.stableKey===item.stableKey)){
    db.checklistItems.push({...item,checklistId:checklist.id,tenantId:tenantId(),assignedTo:item.ownerUserId||'',createdAt:stamp(),updatedAt:stamp(),createdBy:uid()});
   }
  }
  for(const change of preview.changes){
   const row=(db.checklistItems||[]).find(item=>item.id===change.existing.id||item.stableKey===change.resolved.stableKey);
   if(row)Object.assign(row,{ruleSnapshot:change.resolved.ruleSnapshot,documentTypeId:change.resolved.documentTypeId,stage:change.resolved.stage,requirement:change.resolved.requirement,updatedAt:stamp(),version:num(row.version||1)+1});
  }
  saveDemo();
 }else{
  const batch=fb.api.writeBatch(fb.store);
  batch.set(fb.api.doc(fb.store,'projectChecklists',checklist.id),checklist,{merge:true});
  for(const removal of preview.removals){
   batch.update(fb.api.doc(fb.store,'checklistItems',removal.id),{status:'NOT_APPLICABLE',superseded:true,updatedAt:stamp(),version:num(removal.version||1)+1});
  }
  for(const item of preview.additions){
   batch.set(fb.api.doc(fb.store,'checklistItems',item.id),{...item,checklistId:checklist.id,tenantId:tenantId(),assignedTo:'',createdAt:stamp(),updatedAt:stamp(),createdBy:uid()},{merge:true});
  }
  for(const change of preview.changes){
   batch.update(fb.api.doc(fb.store,'checklistItems',change.existing.id),{ruleSnapshot:change.resolved.ruleSnapshot,documentTypeId:change.resolved.documentTypeId,stage:change.resolved.stage,requirement:change.resolved.requirement,updatedAt:stamp(),version:num(change.existing.version||1)+1});
  }
  await batch.commit();
  await refresh();
 }
 await createHistory({recordType:'project',recordId:project.id,event:reconcile?'Documentation checklist reconciled':'Documentation checklist created',comment:resolution.reason});
 return checklist;
}
function openProjectDocumentation(project){
 if(!project||!documentationEnabled()){toast('Documentation is unavailable for this project.',true);return}
 let checklist=(db.projectChecklists||[]).find(item=>item.projectId===project.id);
 if(!checklist){
  initializeProjectDocumentation(project).then(()=>openProjectDocumentation(project)).catch(error=>toast(error.message||'Unable to initialize checklist.',true));
  return;
 }
 const items=(db.checklistItems||[]).filter(item=>item.checklistId===checklist.id);
 const readiness=calculateChecklistReadiness(items);
 const lead=leadOf(project.leadId)||{};
 const itemStatusFilter=String(documentationItemFilter||'ALL');
 const filtered=items.filter(item=>{
  if(itemStatusFilter==='ALL')return true;
  if(itemStatusFilter==='PENDING')return ['PENDING','UPLOADED','UNDER_REVIEW','REJECTED'].includes(item.status);
  return item.status===itemStatusFilter;
 });
 const rows=filtered.map(item=>{
  const owner=item.ownerUserId?personOf(item.ownerUserId):item.ownerRole;
  const versions=(db.documentVersions||[]).filter(version=>version.itemId===item.id&&!version.deletedAt).sort((a,b)=>num(b.versionNo)-num(a.versionNo));
  const documentType=(db.documentationTypes||[]).find(type=>type.id===item.documentTypeId),canGenerate=documentType?.source==='GENERATED'&&GENERATABLE_DOCUMENT_CODES.includes(documentType.code);
  return `<tr><td>${esc(item.stage)}</td><td><strong>${esc(item.documentName)}</strong><small>${esc(item.requirement)} · ${versions.length} version${versions.length===1?'':'s'}</small></td><td>${esc(owner)}</td><td>${item.dueAt?dateLabel(item.dueAt):'Unscheduled'}</td><td>${tag(item.status)}</td><td>${canGenerate?`<button class="cell-action" data-generate-document="${esc(item.id)}" ${isDemo?'':'disabled'}>Generate preview</button>`:''}<button class="cell-action" data-documentation-upload="${esc(item.id)}">Replace / upload</button><button class="cell-action" data-documentation-verify="${esc(item.id)}">Verify</button><button class="cell-action" data-documentation-waive="${esc(item.id)}">Waive</button>${versions.map(version=>`<button class="cell-action" data-document-download="${esc(version.id)}">${version.current?'Download current':'Download'}</button>${businessManager()?`<button class="cell-action" data-document-delete="${esc(version.id)}">Delete</button>`:''}`).join('')}</td></tr>`;
 }).join('');
 const grantRows=(db.customerUploadGrants||[]).filter(grant=>grant.projectId===project.id).map(grant=>`<tr><td>${esc(grant.status||'CREATED')}</td><td>${esc(grant.expiresAt?new Date(grant.expiresAt).toLocaleString():'—')}</td><td>${grant.usageCount||0}/${grant.maxUploads}</td><td>${grant.revokedAt?'Revoked':`<button class="cell-action" data-revoke-upload-grant="${esc(grant.id)}">Revoke</button>`}</td></tr>`).join('');
 openModal(`Documentation · ${lead.customerName||'Project'}`,`Template ${esc(checklist.workflowVersionId||'Unresolved')} · ${esc(checklist.resolutionStatus)}`,`
 <div class="full info-note"><strong>Readiness:</strong> ${readiness.status==='N/A'?'N/A':readiness.status==='NEEDS_CONFIGURATION'?'NEEDS_CONFIGURATION':`${readiness.percent}% (${readiness.completeRequired}/${readiness.applicableRequired} required)`}</div>
 <div class="full head-actions"><button class="btn subtle" type="button" data-open-portal-tracking="${esc(project.id)}">Portal tracking</button><button class="btn subtle" type="button" data-open-subsidy-tracking="${esc(project.id)}">Subsidy claims</button></div>
 <div class="full"><label>Filter status<select name="documentationItemFilter"><option value="ALL" ${itemStatusFilter==='ALL'?'selected':''}>All</option><option value="PENDING" ${itemStatusFilter==='PENDING'?'selected':''}>Pending / rejected</option><option value="VERIFIED" ${itemStatusFilter==='VERIFIED'?'selected':''}>Verified</option><option value="WAIVED" ${itemStatusFilter==='WAIVED'?'selected':''}>Waived</option></select></label></div>
 ${table(['Stage','Document','Owner','Due','Status','Actions'],rows||'<tr><td colspan="6">No checklist items match this filter.</td></tr>')}
 <div class="full panel-title">Customer upload grants</div>
 ${table(['Status','Expires','Usage','Action'],grantRows||'<tr><td colspan="4">No customer upload links created.</td></tr>')}
 ${items.filter(item=>item.status==='PENDING'||item.status==='REJECTED').length?` <div class="full"><label>Requested checklist item<select name="grantItemIds">${items.filter(item=>item.status==='PENDING'||item.status==='REJECTED').map(item=>`<option value="${esc(item.id)}">${esc(item.documentName)}</option>`).join('')}</select></label>${input('grantExpiryHours','Expiry (hours)',48,'number',true,'min="1" max="168"')}${select('grantChannel','Recipient channel',['COPY_LINK','EMAIL','WHATSAPP'], 'COPY_LINK')}${input('grantMaxUploads','Maximum uploads',10,'number',true,'min="1" max="50"')}<label class="full"><input type="checkbox" name="grantRestrictedAuthorization"> I explicitly authorize restricted identity/bank documents</label></div>`:'<div class="full info-note">No pending or rejected checklist items are eligible for customer upload.</div>'}
 `,async values=>{
  documentationItemFilter=values.documentationItemFilter||'ALL';
  const grantItemIds=String(values.grantItemIds||'').split(',').filter(Boolean);
  if(grantItemIds.length){
   if(!isDemo)throw Error('Live public upload grants require a trusted backend and private storage provider.');
   const restrictedTypes=['Identity','Bank','Address','Aadhaar'];
   const restrictedItems=(db.checklistItems||[]).filter(item=>grantItemIds.includes(item.id)&&restrictedTypes.some(type=>String(item.documentName||'').toLowerCase().includes(type.toLowerCase())));
   const result=await createUploadGrant({
    tenantId:tenantId(),projectId:project.id,allowedItemIds:grantItemIds,
    expiresInHours:num(values.grantExpiryHours||48),createdBy:uid(),
    verificationMethod:'OTP',maxUploads:num(values.grantMaxUploads||10),
    restrictedItemIds:restrictedItems.map(item=>item.id),
    channel:values.grantChannel||'COPY_LINK',
    explicitRestrictedAuthorization:values.grantRestrictedAuthorization==='on'
   });
   db.customerUploadGrants.push(result.grant);
   db.uploadGrantEvents.push(createUploadGrantEvent(result.grant.id,'CREATED',{channel:result.grant.channel}));
   const url=new URL(window.location.href);url.searchParams.set('demo','1');url.searchParams.set('customerUpload',result.token);
   navigator.clipboard?.writeText(url.toString()).catch(()=>{});
   saveDemo();
   toast(`Customer upload link created and copied when clipboard access is available.`);
  }
  await initializeProjectDocumentation(project,true);
  setTimeout(()=>openProjectDocumentation(project),0);
 },null,'Reconcile checklist');
}
function projectSubsidyEvidence(project){
 const checklist=(db.projectChecklists||[]).find(item=>item.projectId===project.id),itemIds=new Set((db.checklistItems||[]).filter(item=>item.checklistId===checklist?.id).map(item=>item.id));
 return (db.documentVersions||[]).filter(item=>itemIds.has(item.itemId)&&!item.deletedAt);
}
function openProjectSubsidy(project){
 const claims=(db.subsidyClaims||[]).filter(item=>item.projectId===project.id),lead=leadOf(project.leadId)||{},receipts=db.subsidyReceipts||[];
 const rows=claims.map(claim=>{
  const summary=summarizeSubsidyClaim(claim,receipts),status=deriveSubsidyStatus(claim,receipts),claimReceipts=receipts.filter(item=>item.claimId===claim.id).sort((a,b)=>String(b.receivedDate||b.reversedAt||'').localeCompare(String(a.receivedDate||a.reversedAt||'')));
  return `<tr><td>${esc(claim.schemeCode)}<small>${esc(claim.schemeVersionOrSource||'')}</small></td><td>${esc(claim.eligibilityStatus)}</td><td>${claim.expectedAmount==null?'—':money(claim.expectedAmount)}</td><td>${claim.approvedAmount==null?'—':money(claim.approvedAmount)}</td><td>${money(summary.receivedAmount)}</td><td>${summary.outstandingAmount==null?'Unknown':money(summary.outstandingAmount)}${summary.overpayment?' · Review required':''}</td><td>${tag(status)}</td><td><button class="cell-action" data-edit-subsidy-claim="${esc(claim.id)}">Update</button>${claim.status==='APPROVED'||claim.status==='PARTIALLY_CREDITED'?`<button class="cell-action" data-add-subsidy-receipt="${esc(claim.id)}">Add receipt</button>`:''}</td></tr>${claimReceipts.map(receipt=>`<tr><td colspan="2">${receipt.status==='REVERSED'?'Receipt reversal':'Receipt'} · ${esc(receipt.maskedReference||'No reference')}</td><td>${dateLabel(receipt.receivedDate||receipt.reversedAt)}</td><td>${money(receipt.amount)}</td><td colspan="2">${esc(receipt.reason||receipt.evidenceVersionId||'Evidence recorded')}</td><td>${tag(receipt.status)}</td><td>${receipt.status==='CONFIRMED'&&!(receipts||[]).some(row=>row.receiptId===receipt.id)?`<button class="cell-action" data-reverse-subsidy-receipt="${esc(receipt.id)}">Reverse</button>`:''}</td></tr>`).join('')}`;
 }).join('');
 openModal(`Subsidy claims · ${lead.customerName||'Project'}`,'Claims and receipts are separate from invoices and customer payments. Eligibility and amounts are manually verified; no estimate is hardcoded.',`
 ${claims.length?table(['Scheme / version','Eligibility','Expected estimate','Approved','Received','Outstanding','Status','Action'],rows):'<div class="full info-note">No subsidy claims recorded. Non-subsidy projects do not count as pending claims.</div>'}
 <div class="full head-actions"><button class="btn primary" type="button" data-new-subsidy-claim="${esc(project.id)}">+ Add scheme claim</button></div>
 `,async()=>{});
}
function openSubsidyClaim(project=null,existing=null){
 if(!isDemo&&!canManageFinance()){toast('Only authorized managers can update subsidy claims.',true);return}
 const projects=project?[project]:visible(db.installations||[]);
 if(!projects.length){toast('Create a project before tracking a subsidy claim.',true);return}
 const selectedProject=project||projects[0],evidence=projectSubsidyEvidence(selectedProject),lead=leadOf(selectedProject.leadId)||{},source=existing||{eligibilityStatus:'UNKNOWN',status:'NOT_STARTED',currency:'INR'};
 const statuses=SUBSIDY_CLAIM_STATUSES.filter(status=>!['PARTIALLY_CREDITED','CREDITED'].includes(status));
 openModal(existing?'Update subsidy claim':'Add subsidy claim','Eligibility and estimate are manually sourced; approval amount must be recorded only from verified authority evidence.',`
 ${!project?select('projectId','Project',projects.map(item=>({id:item.id,name:`${leadOf(item.leadId)?.customerName||'Project'} · ${fmtKw(item.capacityKw)}`})),selectedProject.id):''}
 ${input('schemeCode','Scheme code',source.schemeCode||'','text',true)}
 ${input('schemeVersionOrSource','Scheme version / source',source.schemeVersionOrSource||'','text',true)}
 ${select('eligibilityStatus','Eligibility',SUBSIDY_ELIGIBILITY,source.eligibilityStatus||'UNKNOWN')}
 ${textarea('eligibilityBasis','Eligibility basis',source.eligibilityBasis||'')}
 ${input('eligibilitySource','Eligibility source / URL or reference',source.eligibilitySource||'')}
 ${input('eligibilityVerifiedAt','Eligibility verified date',source.eligibilityVerifiedAt||'','date')}
 ${input('expectedAmount','Expected amount (estimate; INR)',source.expectedAmount??'','number')}
 ${select('status','Claim status',statuses,source.status||'NOT_STARTED')}
 ${input('submissionDate','Submission date',source.submissionDate||'','date')}
 ${input('submissionPendingReason','Submission date pending reason',source.submissionPendingReason||'')}
 ${input('approvedAmount','Externally confirmed approved amount (INR)',source.approvedAmount??'','number')}
 ${input('approvalDate','Approval date',source.approvalDate||'','date')}
 ${input('rejectionReason','Rejection reason',source.rejectionReason||'')}
 ${select('evidenceVersionId','Claim evidence',[{id:'',name:'No evidence selected'},...evidence.map(item=>({id:item.id,name:`${item.filename||item.itemId} · v${item.versionNo}`}))],source.evidenceVersionId||'',false)}
 `,async values=>{
  const targetProject=project||projects.find(item=>item.id===values.projectId);
  if(!targetProject)throw Error('Select a valid project for this subsidy claim.');
  const targetLead=leadOf(targetProject.leadId)||{},targetEvidence=projectSubsidyEvidence(targetProject);
  const now=stamp(),claim={
   ...(existing||{}),tenantId:tenantId(),projectId:targetProject.id,leadId:targetProject.leadId,
   assignedTo:existing?.assignedTo||targetLead.assignedTo||uid(),schemeCode:values.schemeCode.trim(),
   schemeVersionOrSource:values.schemeVersionOrSource.trim(),eligibilityStatus:values.eligibilityStatus,
   eligibilityBasis:values.eligibilityBasis.trim(),eligibilitySource:values.eligibilitySource.trim(),
   eligibilityVerifiedAt:values.eligibilityVerifiedAt||'',verifiedBy:values.eligibilityStatus==='UNKNOWN'?'':uid(),
   expectedAmount:values.expectedAmount===''?null:num(values.expectedAmount),
   approvedAmount:values.approvedAmount===''?null:num(values.approvedAmount),currency:'INR',
   status:values.status,applicabilityStatus:'APPLICABLE',submissionDate:values.submissionDate||'',submissionPendingReason:values.submissionPendingReason.trim(),
   approvalDate:values.approvalDate||'',rejectionReason:values.rejectionReason.trim(),
   evidenceVersionId:values.evidenceVersionId||'',version:num(existing?.version||0)+1,
   createdAt:existing?.createdAt||now,updatedAt:now,createdBy:existing?.createdBy||uid(),updatedBy:uid()
  };
  const validated=validateSubsidyClaim(claim,db.subsidyClaims||[]);
  if(validated.evidenceVersionId&&!targetEvidence.some(item=>item.id===validated.evidenceVersionId))throw Error('Claim evidence must belong to this project.');
  await writeRecord('subsidyClaims',validated,existing?.id);
  openProjectSubsidy(targetProject);
 });
 const projectSelect=$('#modal-root [name="projectId"]'),evidenceSelect=$('#modal-root [name="evidenceVersionId"]');
 if(projectSelect&&evidenceSelect)projectSelect.addEventListener('change',()=>{
  const selected=projects.find(item=>item.id===projectSelect.value);
  const options=[{id:'',name:'No evidence selected'},...(selected?projectSubsidyEvidence(selected):[]).map(item=>({id:item.id,name:`${item.filename||item.itemId} · v${item.versionNo}`}))];
  evidenceSelect.innerHTML=options.map(item=>`<option value="${esc(item.id)}">${esc(item.name)}</option>`).join('');
 });
}
function openSubsidyReceipt(claim){
 if(!isDemo&&!canManageFinance()){toast('Only authorized managers can record subsidy receipts.',true);return}
 const project=(db.installations||[]).find(item=>item.id===claim.projectId),evidence=project?projectSubsidyEvidence(project):[];
 if(!project)throw Error('Project not found for this subsidy claim.');
 openModal('Record subsidy receipt','Record only an actual receipt supported by same-project evidence. Enter at most the last four reference digits; do not enter bank account numbers.',`
 ${input('amount','Amount received (INR)','', 'number',true,'min="0.01" step="0.01"')}
 ${input('receivedDate','Receipt date',today(),'date',true)}
 ${input('referenceLastFour','Last four reference digits only','','text',false,'maxlength="4" inputmode="numeric" pattern="[0-9]{0,4}"')}
 ${select('evidenceVersionId','Receipt evidence',evidence.map(item=>({id:item.id,name:`${item.filename||item.itemId} · v${item.versionNo}`})),'',true)}
 ${input('idempotencyKey','Receipt idempotency key',crypto.randomUUID(),'text',true)}
 `,async values=>{
  if(!/^\d{0,4}$/.test(values.referenceLastFour))throw Error('Enter no reference or only its last four digits.');
  const receipt={
   tenantId:tenantId(),projectId:claim.projectId,leadId:claim.leadId,assignedTo:claim.assignedTo,
   claimId:claim.id,amount:num(values.amount),receivedDate:values.receivedDate,
   maskedReference:values.referenceLastFour?`••••${values.referenceLastFour}`:'',
   evidenceVersionId:values.evidenceVersionId,idempotencyKey:values.idempotencyKey.trim(),
   status:'CONFIRMED',recordedBy:uid(),createdAt:stamp()
  };
  const validated=validateSubsidyReceipt(receipt,db.subsidyReceipts||[],{
   claim,evidenceBelongsToProject:(id,projectId,tenant)=>evidence.some(item=>item.id===id)&&projectId===project.id&&tenant===tenantId()
  });
  if(validated.duplicate){toast('This receipt was already recorded.');openProjectSubsidy(project);return}
  await writeRecord('subsidyReceipts',validated,'');
  const nextStatus=deriveSubsidyStatus(claim,db.subsidyReceipts||[]);
  await writeRecord('subsidyClaims',{status:nextStatus,version:num(claim.version)+1,updatedAt:stamp(),updatedBy:uid()},claim.id);
  if(validated.requiresReview)toast('Receipt recorded; overpayment is flagged for review.',true);
  openProjectSubsidy(project);
 });
}
function projectGenerationSnapshot(project,lead){
 const quote=(db.quotations||[]).filter(item=>item.leadId===project.leadId&&normalizeQuotationStatus(item.status)==='Accepted').sort((a,b)=>String(b.acceptedAt||b.updatedAt||'').localeCompare(String(a.acceptedAt||a.updatedAt||'')))[0];
 const survey=(db.surveys||[]).find(item=>item.leadId===project.leadId);
 const equipment=(project.equipment||[]).map(item=>({brand:item.brand||'',model:item.model||'',serial:item.serial||'',category:item.category||''}));
 return {
  customer:{name:lead.customerName||'',address:lead.address||'',phone:lead.phone||''},
  project:{reference:project.projectNo||project.id,system_type:quote?.systemType||'',capacity_kw:project.capacityKw||'',site_address:project.siteAddress||lead.address||''},
  electricity:{consumer_number:survey?.consumerNumber||'',discom:survey?.discomId||''},
  quote:{accepted_version:quote?.version||'',amount:quote?.customerPayable??quote?.price??''},
  invoice:{reference:(db.invoices||[]).find(item=>item.leadId===project.leadId)?.invoiceNo||''},
  installer:{legal_name:project.installer||companyName(),address:db.workspace?.companyProfile?.address||''},
  equipment:{items:equipment},
  installation:{start_date:project.startDate||'',commissioned_date:project.commissionedAt||''},
  warranty:{terms:project.warrantyTerms||''}
 };
}
function openDocumentGeneration(itemId){
 if(!isDemo){toast('Live document generation is unavailable until a trusted renderer and private PDF storage are deployed.',true);return}
 const item=(db.checklistItems||[]).find(row=>row.id===itemId),checklist=item&&(db.projectChecklists||[]).find(row=>row.id===item.checklistId),project=checklist&&(db.installations||[]).find(row=>row.id===checklist.projectId);
 if(!item||!project){toast('Project checklist item was not found.',true);return}
 const type=(db.documentationTypes||[]).find(row=>row.id===item.documentTypeId),templates=(db.documentTemplates||[]).filter(row=>row.documentTypeCode===type?.code&&row.status==='PUBLISHED').sort((a,b)=>num(b.versionNo)-num(a.versionNo));
 if(!type||type.source!=='GENERATED'||!GENERATABLE_DOCUMENT_CODES.includes(type.code)){toast('Only approved internal generated documents can be previewed.',true);return}
 if(!templates.length){toast('Publish a generation template for this document type first.',true);return}
 openModal(`Generate preview · ${item.documentName}`,'This browser-only preview is not saved as a secure PDF and is not an authority approval.',`
 ${select('generationTemplateId','Published template',templates.map(template=>({id:template.id,name:`${template.name} · v${template.versionNo}`})),templates[0].id)}
 <div class="full info-note">Missing project data will block generation when the selected template marks it REQUIRED. No official document, application, or approval is created.</div>
 `,async values=>{
  const template=templates.find(row=>row.id===values.generationTemplateId);
  if(!template)throw Error('Select a published template.');
  const snapshot=projectGenerationSnapshot(project,leadOf(project.leadId)||{});
  const content=renderDocumentTemplate(template,snapshot);
  const job=await createGenerationJob({itemId:item.id,template,inputSnapshot:snapshot,requestedBy:uid(),existingJobs:db.generationJobs||[]});
  if(!db.generationJobs.some(row=>row.id===job.id))db.generationJobs.push({...job,status:'PREVIEW_READY',outputVersionId:null,errors:['Browser preview only; PDF bytes are not persisted.']});
  saveDemo();
  openPrintWindow(`${item.documentName} · preview`,`<div class="solar-quotation"><h1>${esc(item.documentName)}</h1><p>${esc(leadOf(project.leadId)?.customerName||'')}</p>${content}<p class="print-disclaimer">INTERNAL PREVIEW — not an authority-issued certificate or approval. Verify all values before use. To keep this document, use Print / Save as PDF; the file will not be uploaded to MySolarDesk.</p></div>`);
 });
}
function openPortalTracking(project){
 const applications=(db.portalApplications||[]).filter(item=>item.projectId===project.id).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
 const rows=applications.map(application=>{
  const history=(db.portalStatusEvents||[]).filter(event=>event.applicationId===application.id).sort((a,b)=>String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')));
  const warnings=portalReadinessWarnings(application,project);
  return `<tr><td>${esc(application.applicationKind)}</td><td>${esc(application.providerCode||'—')}</td><td>${esc(application.reference||application.referencePendingReason||'Reference pending')}</td><td>${tag(application.status)}</td><td>${application.lastVerifiedAt?dateLabel(application.lastVerifiedAt):'Not verified'}</td><td>${esc(application.source||'MANUAL')}</td><td>${warnings.map(esc).join('<br>')||'—'}</td><td><button class="cell-action" data-edit-portal-application="${esc(application.id)}">Update</button>${application.status==='REJECTED'?`<button class="cell-action" data-resubmit-portal-application="${esc(application.id)}">New attempt</button>`:''}${history.length?`<button class="cell-action" data-view-portal-history="${esc(application.id)}">History (${history.length})</button>`:''}</td></tr>`;
 }).join('');
 openModal(`Portal tracking · ${leadOf(project.leadId)?.customerName||'Project'}`,'Manual records only. MySolarDesk does not sign in to, scrape or submit to government portals.',`
 <div class="full info-note">National Portal, state DISCOM, feasibility, net-meter, inspection and commissioning records are separate. A portal update is not a subsidy receipt. Official portal links are omitted until verified and allowlisted by an administrator.</div>
 ${table(['Application','Provider','Reference','Status','Last observed','Source','Readiness warnings','Action'],rows||'<tr><td colspan="8">No portal applications recorded.</td></tr>')}
 <div class="head-actions"><button class="btn primary" type="button" data-new-portal-application="${esc(project.id)}">+ Add manual application</button></div>
 `,async()=>{});
}
function openPortalApplication(project,existing=null,parentAttempt=null){
 if(!isDemo&&!elevated()){toast('Only authorized project managers can record portal updates.',true);return}
 const parent=parentAttempt||(existing?.parentApplicationId?db.portalApplications.find(item=>item.id===existing.parentApplicationId):null);
 const projectChecklist=(db.projectChecklists||[]).find(item=>item.projectId===project.id);
 const itemIds=new Set((db.checklistItems||[]).filter(item=>item.checklistId===projectChecklist?.id).map(item=>item.id));
 const evidence=(db.documentVersions||[]).filter(item=>itemIds.has(item.itemId)&&!item.deletedAt);
 const source=existing||{applicationKind:parent?.applicationKind||'NATIONAL',providerCode:parent?.providerCode||'',status:'NOT_STARTED',source:'MANUAL',submittedAt:'',lastVerifiedAt:today(),revision:0,parentApplicationId:parent?.id||''};
 openModal(existing?'Update manual portal record':parent?'Create resubmission attempt':'Add manual portal record','Status changes append an immutable event. Evidence must belong to this project.',`
 ${select('applicationKind','Application kind',PORTAL_APPLICATION_KINDS,source.applicationKind)}
 ${input('providerCode','Provider code',source.providerCode||'','text',true)}
 ${input('reference','External reference (if known)',source.reference||'')}
 ${select('status','Status',PORTAL_STATUSES,source.status||'UNKNOWN')}
 ${input('submittedAt','Submission date',String(source.submittedAt||'').slice(0,10),'date')}
 ${input('referencePendingReason','Reason reference is pending',source.referencePendingReason||'')}
 ${input('lastVerifiedAt','Observed / verified date',String(source.lastVerifiedAt||today()).slice(0,10),'date',true)}
 ${select('evidenceVersionId','Evidence version',evidence.map(item=>({id:item.id,name:`${item.filename||item.itemId} · v${item.versionNo}`})),source.evidenceVersionId||'',false)}
 ${textarea('notes','Notes',source.notes||'')}
 ${input('changeReason','Reason for update / correction',parent?'Resubmission after rejection':existing?'Manual status update':'Initial manual entry','text',Boolean(existing))}
 `,async values=>{
  const timestamp=stamp(),application={
   ...(existing||{}),tenantId:tenantId(),projectId:project.id,applicationKind:values.applicationKind,
   providerCode:values.providerCode.trim(),reference:values.reference.trim(),status:values.status,assignedTo:existing?.assignedTo||uid(),
   submittedAt:values.submittedAt||'',referencePendingReason:values.referencePendingReason.trim(),
   lastVerifiedAt:values.lastVerifiedAt||'',source:'MANUAL',ownerId:existing?.ownerId||uid(),
   notes:values.notes.trim(),evidenceVersionId:values.evidenceVersionId||'',
   parentApplicationId:parent?.id||existing?.parentApplicationId||'',
   revision:num(existing?.revision||0)+1,updatedAt:timestamp,createdAt:existing?.createdAt||timestamp,
   createdBy:existing?.createdBy||uid()
  };
  const checklist=(db.projectChecklists||[]).find(item=>item.projectId===project.id),attributes=checklist?.snapshotAttributes||{};
  const projectQuote=(db.quotations||[]).find(quote=>quote.id===project.quotationId)||{};
  const applicability=portalApplicability({
   schemeCode:attributes.schemeCode||project.schemeCode||projectQuote.schemeCode||'UNKNOWN',
   systemType:attributes.systemType||project.systemType||projectQuote.systemType||'UNKNOWN',
   applicationKind:values.applicationKind
  });
  application.applicabilityStatus=applicability.status;
  application.applicabilityReason=applicability.reason;
  const valid=validatePortalApplication(application,{
   existingApplications:db.portalApplications||[],
   evidenceBelongsToProject:(versionId,projectId,tenant)=>evidence.some(version=>version.id===versionId&&tenant===tenantId()&&projectId===project.id),
   now:new Date()
  });
  const applicationId=await writeRecord('portalApplications',valid,existing?.id);
  const saved={...valid,id:applicationId};
  const priorStatus=existing?.status||'NOT_STARTED';
  if(priorStatus!==saved.status||existing){
   const event=createPortalStatusEvent({...saved,status:priorStatus},saved.status,{
    actorId:uid(),observedAt:`${values.lastVerifiedAt||today()}T00:00:00.000Z`,
    recordedAt:timestamp,reason:values.changeReason||'',evidenceVersionId:saved.evidenceVersionId
   });
   event.applicationId=applicationId;event.projectId=project.id;event.tenantId=tenantId();event.assignedTo=saved.assignedTo;
   await writeRecord('portalStatusEvents',event,'');
  }
  openPortalTracking(project);
 });
}
function openPortalHistory(applicationId){
 const events=(db.portalStatusEvents||[]).filter(item=>item.applicationId===applicationId).sort((a,b)=>String(b.recordedAt||'').localeCompare(String(a.recordedAt||'')));
 openModal('Portal status history','Manual observations are retained as a timeline; corrections do not erase prior events.',table(['From','To','Observed','Recorded','Reason','Actor'],events.map(event=>`<tr><td>${esc(event.fromStatus)}</td><td>${esc(event.toStatus)}</td><td>${dateLabel(event.observedAt)}</td><td>${dateLabel(event.recordedAt)}</td><td>${esc(event.reason||'—')}</td><td>${esc(personOf(event.actorId))}</td></tr>`).join('')||'<tr><td colspan="6">No status events.</td></tr>'),async()=>{});
}
let documentationItemFilter='ALL';
async function renderCustomerUploadPage(token){
 const hash=await (await import('./customer-upload.js')).sha256Text(token);
 const grant=(db.customerUploadGrants||[]).find(row=>row.tokenHash===hash);
 if(!grant){
  document.body.innerHTML='<main style="max-width:560px;margin:10vh auto;padding:24px;font-family:system-ui"><h1>Upload link unavailable</h1><p>This link is invalid, expired or revoked. Contact the installation company for assistance.</p></main>';return;
 }
 try{
  await exchangeUploadGrant(grant,token);
  db.uploadGrantEvents.push(createUploadGrantEvent(grant.id,'OPENED',{channel:'PUBLIC_PAGE'}));
  saveDemo();
 }catch(error){
  document.body.innerHTML=`<main style="max-width:560px;margin:10vh auto;padding:24px;font-family:system-ui"><h1>Upload link unavailable</h1><p>${esc(error.message)}</p><p>Contact the installation company for assistance.</p></main>`;return;
 }
 const project=(db.installations||[]).find(row=>row.id===grant.projectId);
 const lead=project?leadOf(project.leadId):null;
 const items=(db.checklistItems||[]).filter(item=>grant.allowedItemIds.includes(item.id));
 const markup=` <main style="max-width:680px;margin:24px auto;padding:20px;font-family:system-ui"><h1>${esc(companyName())}</h1><h2>Submit project documents</h2><p>${esc(lead?.customerName||'Customer')} · ${project?fmtKw(project.capacityKw):'Project'} · ${esc(project?.status||'Active')}</p><p>Your documents are used only for this project's documentation. Identity and bank documents are handled with restricted access.</p><form id="customer-upload-form"><label>Verification OTP (demo: 246810)<input name="otp" inputmode="numeric" autocomplete="one-time-code" required></label><label class="full"><input name="consent" type="checkbox" required> I consent to collection and processing of the requested documents for this project.</label>${items.map(item=>{const type=(db.documentationTypes||[]).find(row=>row.id===item.documentTypeId);return `<section style="border:1px solid #ddd;padding:12px;margin-top:12px"><strong>${esc(item.documentName)}</strong><label>File<input name="file_${esc(item.id)}" type="file" accept="${esc((type?.allowedMimeTypes||['application/pdf','image/jpeg','image/png']).join(','))}" required></label></section>`}).join('')}<button class="btn primary" type="submit">Submit securely</button><p id="customer-upload-status"></p></form></main>`;
 document.body.innerHTML=markup;
 $('#customer-upload-form').addEventListener('submit',async event=>{
  event.preventEvent?.();
  event.preventDefault();
  const form=new FormData(event.target);
  try{
   const verification=await verifyGrantOtp(grant,String(form.get('otp')).trim());
   if(!verification.verified){Object.assign(grant,verification);saveDemo();throw Error('Incorrect OTP or verification limit reached.')}
   Object.assign(grant,verification);
   const consent=finalizeCustomerConsent(grant.id);db.consentRecords.push(consent);
   for(const item of items){
    const file=form.get(`file_${item.id}`);
    if(!(file instanceof File)||file.size<=0)throw Error('A file is required for every requested item.');
    const type=(db.documentationTypes||[]).find(row=>row.id===item.documentTypeId);
    const grantCheck=consumeUpload(grant,item.id);
    if(grantCheck.duplicate)continue;
    Object.assign(grant,grantCheck.grant);
    const upload=initiateDocumentUpload(type,{filename:file.name,size:file.size,mime:file.type},grant.tenantId,'customer',DEFAULT_ALLOWED_MIME_TYPES?20*1024*1024:20*1024*1024);
    const bytes=new Uint8Array(await file.arrayBuffer());
    validateActualFileSignature(bytes,file.type);
    const checksum=await sha256Hex(await file.arrayBuffer());
    let version=finalizeDocumentVersion({...upload,status:'PENDING'},file.type,file.size,checksum,(db.documentVersions||[]).filter(row=>row.itemId===item.id));
    version={...version,itemId:item.id,attachmentGroupId:`AG-${item.id}`,current:true,source:'CUSTOMER'};
    db.documentVersions.push(applyScanResult(version,'CLEAN'));
    const updated=transitionChecklistItem(item,'UPLOAD',{expectedVersion:item.version});
    updated.status='UNDER_REVIEW';updated.updatedAt=stamp();Object.assign(item,updated);
   }
   db.uploadGrantEvents.push(createUploadGrantEvent(grant.id,'SUBMITTED',{itemCount:items.length}));
   grant.status='SUBMITTED';saveDemo();
   $('#customer-upload-status').textContent='Documents submitted securely. Reference: '+grant.id;
   event.target.querySelector('button').disabled=true;
  }catch(error){$('#customer-upload-status').textContent=error.message||'Submission failed.'}
 });
}
function openInstallation(existing){
 if(!existing){
  const eligible=(db.quotations||[]).filter(quote=>normalizeQuotationStatus(quote.status)==='Accepted').map(quote=>({quote,order:(db.salesOrders||[]).find(item=>item.quotationId===quote.id)})).find(({quote,order})=>order&&bookingAdvanceVerified(associateUnlinkedBookingAdvances(db.payments||[],db.salesOrders||[],quote.leadId,order).map(payment=>({...payment,status:normalizePaymentStatus(payment.status)})),quote.leadId,order,quote));
  if(!eligible){if(visible(db.installations).length){toast('Projects already exist. Select a project from the tracker to update it.');return}toast('A project is created only after an accepted quotation’s required booking advance is verified.',true);goPage('payments');return}
  const project=(db.installations||[]).find(item=>item.orderId===eligible.order.id||item.quotationId===eligible.quote.id);
  if(project){toast('This quotation already has a project. Select it from the tracker to update it.');return}
  ensureProjectForAcceptedQuotation(eligible.quote,eligible.order).then(projectId=>{if(projectId){goPage('installations');toast('Project created successfully.')}}).catch(error=>toast(error.message||'Unable to create the project.',true));
  return
 }
 const p=existing,choices=choiceLeads(true);
 const legacyStage={'Planning':0,'Material Ordered':0,'Structure':1,'Panels':2,'Wiring':3,'Testing':4,'Commissioned':8,'Handover':10},legacyIndex=legacyStage[p.status]??INSTALLSTATUS.indexOf(p.status);
 const milestones=INSTALLSTATUS.map((name,index)=>p.milestones?.find(item=>item.name===name)||{name,status:index<legacyIndex?'Completed':index===legacyIndex?'In Progress':'Pending'});
 const checklist=milestones.map((item,index)=>select(`milestone_${index}`,item.name,['Pending','In Progress','Completed'],item.status)).join('');
 openModal(existing?'Update project':'Start installation','Eleven-step execution checklist from material procurement through handover. Technical sign-off is recorded separately after supervisor review.',`${existing?`<div class="full"><strong>${esc(leadOf(p.leadId)?.customerName||'')}</strong></div>`:formLead('',true)}${input('capacityKw','Capacity (kWp)',p.capacityKw||'','number',true,'min="0.1" step="0.1"')}${input('installer','EPC contractor / installer',p.installer||'')}${input('targetDate','Planned completion',p.targetDate||isoOffset(21),'date')}${checklist}${textarea('notes','Site / execution notes',p.notes||'')}`,async x=>{
  const leadId=existing?.leadId||x.leadId,lead=leadOf(leadId),steps=INSTALLSTATUS.map((name,index)=>({name,status:x[`milestone_${index}`]})),next=steps.find(item=>item.status!=='Completed');
  const nextIndex=steps.findIndex(item=>item.status!=='Completed');
  const previousIndex=existing?.milestones?.length?existing.milestones.findIndex(item=>item.status!=='Completed'):legacyIndex;
  const advancing=nextIndex>(previousIndex<0?-1:previousIndex);
  const gate=executionGateForLead(leadId);if(!isDemo&&advancing&&!gate.allowed)throw Error(`Execution release requires 80% cumulative verified collection. Current verified collection is ${gate.percent.toFixed(1)}%.`);
  const data={leadId,quotationId:existing?.quotationId||'',assignedTo:existing?.assignedTo||lead.assignedTo,orderId:existing?.orderId||db.salesOrders.find(order=>order.leadId===leadId)?.id||'',capacityKw:num(x.capacityKw),installer:x.installer,targetDate:x.targetDate,status:next?.name||'Handover',milestones:steps,notes:x.notes,updatedAt:stamp()};
  if(!existing){data.createdBy=uid();data.createdAt=stamp()}
  if(!next){
   if(!technical.approved)throw Error('Technical sign-off is required before project completion.');
   if(!technical.evidence.trim())throw Error('Attach technical acceptance evidence before project completion.');
   const completion=completionGateForProject({...existing,...data});if(!completion.allowed)throw Error(completion.reasons.join(' '));
   data.completedAt=stamp();data.completedBy=uid();
  }
   const projectId=await writeRecord('installations',data,existing?.id);
   if(!existing)await ensureProjectPaymentMilestones(leadId,projectId);
   if(!next){
    await ensureAmcForCompletedProject(projectId,leadId,data);
   }
 },existing?{recordType:'project',recordId:existing.id}:null)
}
function invoiceSettingsForm(){
 const settings={...defaultInvoiceSettings(),...(db.invoiceSettings||{})},previous={...settings},milestones=(settings.milestones||DEFAULT_PAYMENT_MILESTONES).map(item=>`${item.name}|${item.percent}|${item.trigger}`).join('\n');
 openModal('Company invoice settings','Company details are applied to new invoices. Confirm GST registration and bank details before issuing.',`${input('invoicePrefix','Invoice number prefix',settings.invoicePrefix,'text',true)}${input('gstin','Company GSTIN',settings.gstin)}${input('state','Seller state / jurisdiction',settings.state)}${textarea('address','Company billing address',settings.address)}${select('taxMode','Default GST treatment',[{id:'split',name:'CGST + SGST'},{id:'igst',name:'IGST'}],settings.taxMode||'split')}${input('bankName','Bank name',settings.bankName)}${input('bankAccount','Bank account',settings.bankAccount)}${input('ifsc','IFSC',settings.ifsc)}${input('paymentTerms','Default payment terms',settings.paymentTerms)}${input('reminderOffsets','Reminder days: before due, due date, after due (comma-separated)',(settings.reminderOffsets||[3,0,7]).join(','))}${textarea('reminderTemplate','Reminder message template (use {customer}, {invoice}, {balance}, {dueDate})',settings.reminderTemplate||'Hello {customer}, invoice {invoice} for {balance} is due on {dueDate}. Please let us know when payment is arranged.')}${textarea('milestonePlan','Default milestones (one per line: Name | Percent | Trigger)',milestones)}`,async values=>{
  const parsed=values.milestonePlan.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{const [name,percent,trigger]=line.split('|').map(part=>part.trim());return{name,percent:num(percent),trigger}})
  if(!parsed.length||parsed.some(item=>!item.name||!item.trigger||item.percent<=0)||Math.round(parsed.reduce((sum,item)=>sum+item.percent,0)*100)/100!==100)throw Error('Payment milestone percentages must be positive and add up to exactly 100%.');
  const reminderOffsets=values.reminderOffsets.split(',').map(value=>Number(value.trim()));
  if(reminderOffsets.length!==3||reminderOffsets.some(value=>!Number.isInteger(value)||value<0||value>365))throw Error('Reminder offsets must be three whole numbers from 0 to 365 days.');
  const data={...settings,invoicePrefix:values.invoicePrefix.trim(),gstin:values.gstin.trim(),state:values.state.trim(),address:values.address.trim(),taxMode:values.taxMode,bankName:values.bankName.trim(),bankAccount:values.bankAccount.trim(),ifsc:values.ifsc.trim(),paymentTerms:values.paymentTerms.trim(),reminderOffsets,reminderTemplate:values.reminderTemplate.trim(),milestones:parsed,tenantId:tenantId(),updatedAt:stamp(),updatedBy:uid()};
  if(!data.invoicePrefix)throw Error('Enter an invoice prefix.');
  if(isDemo){db.invoiceSettings=data;saveDemo()}else await fb.api.setDoc(fb.api.doc(fb.store,'invoiceSettings',tenantId()),data,{merge:true});
  db.invoiceSettings=data;
  const auditedFields=['invoicePrefix','gstin','state','address','taxMode','bankName','bankAccount','ifsc','paymentTerms','reminderOffsets','reminderTemplate','milestones'],auditValue=(field,value)=>['bankAccount','ifsc'].includes(field)?(value?'(configured)':'(empty)'):Array.isArray(value)?JSON.stringify(value):historyValue(field,value);
  for(const field of auditedFields)if(JSON.stringify(previous[field])!==JSON.stringify(data[field]))await createHistory({recordType:'invoice',recordId:`settings-${tenantId()}`,assignedTo:uid(),event:'Invoice setting changed',field,fieldLabel:`Company invoice setting: ${field}`,previousValue:auditValue(field,previous[field]),newValue:auditValue(field,data[field])});
 })
}
function parseInvoiceItems(value){
 return String(value||'').split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(line=>{
  const [description,quantity,unitPrice,gstRate]=line.split('|').map(part=>part.trim());
  if(!description||quantity===undefined||unitPrice===undefined||gstRate===undefined)throw Error('Each invoice item must be entered as Description | Qty | Unit price | GST %.');
  return{description,quantity:num(quantity),unitPrice:num(unitPrice),gstRate:num(gstRate)}
 })
}
function quotationTaxableValue(quote){if(quote?.taxableValue!==undefined)return num(quote.taxableValue);return (quote?.lineItems||[]).length?quote.lineItems.reduce((sum,item)=>sum+num(item.quantity)*num(item.unitPrice),0):num(quote?.price)}
function invoiceItemFromQuotation(quote){return {description:`${fmtKw(quote.capacityKw)} ${quote.systemType||'Solar'} kit and installation`,quantity:1,unitPrice:quotationTaxableValue(quote),gstRate:num(quote.gstRate??DEFAULT_GST_RATE)}}
function openInvoice(existing,requestedLeadId){
 if(!canManageFinance()){toast('Only authorized managers can create or change invoices.',true);return}
 const invoice=existing||{},acceptedQuotes=visible(db.quotations).filter(quote=>['Accepted','Converted to Project'].includes(normalizeQuotationStatus(quote.status))),defaultQuote=acceptedQuotes.find(quote=>quote.id===invoice.quotationId)||acceptedQuotes.find(quote=>quote.leadId===requestedLeadId)||acceptedQuotes[0],leadId=invoice.leadId||requestedLeadId||defaultQuote?.leadId,leads=choiceLeads(),projects=visible(db.installations).filter(project=>!leadId||project.leadId===leadId),quoteOptions=[{id:'',name:'No quotation selected'},...acceptedQuotes.map(quote=>({id:quote.id,name:`${leadOf(quote.leadId)?.customerName||'Customer'} · ${quotationReference(quote)}`}))],projectOptions=[{id:'',name:'No project selected'},...projects.map(project=>({id:project.id,name:`${leadOf(project.leadId)?.customerName||'Project'} · ${project.id}`}))];
 if(existing&&existing.status!=='Draft'){toast('Issued invoices cannot be edited. Use a cancellation or credit-note workflow.',true);return}
 if(!existing&&!leads.length){toast('Create a customer lead first.',true);return}
 const selectedQuote=acceptedQuotes.find(quote=>quote.id===invoice.quotationId)||defaultQuote,initialItems=invoice.items||(selectedQuote?[invoiceItemFromQuotation(selectedQuote)]:[{description:'Solar supply and installation',quantity:1,unitPrice:0,gstRate:0}]),itemText=initialItems.map(item=>`${item.description||item.productName||'Solar project item'} | ${item.quantity||1} | ${item.unitPrice??item.rate??0} | ${item.gstRate||0}`).join('\n'),settings=db.invoiceSettings||defaultInvoiceSettings(),fields=`${select('leadId','Customer / lead',leads,leadId||leads[0]?.id)}${select('quotationId','Approved quotation (optional)',quoteOptions,invoice.quotationId||selectedQuote?.id||'',false)}${select('projectId','Project (optional)',projectOptions,invoice.projectId||'',false)}${select('invoiceType','Document type',INVOICE_TYPES,invoice.invoiceType||'Tax Invoice')}${input('issueDate','Invoice date',invoice.issueDate||today(),'date',true)}${input('dueDate','Payment due date',invoice.dueDate||isoOffset(15),'date',true)}${select('gstEnabled','GST billing',[{id:'yes',name:'GST'},{id:'no',name:'Non-GST'}],invoice.gstEnabled===false?'no':'yes')}${textarea('items','Items: Description | Quantity | Unit price | GST %',itemText)}${input('discountAmount','Discount amount (₹)',invoice.discountAmount||0,'number',false,'min="0" step="0.01"')}${select('taxMode','GST treatment',[{id:'split',name:'CGST + SGST'},{id:'igst',name:'IGST'}],invoice.taxMode||settings.taxMode||'split')}${textarea('notes','Notes / supply description',invoice.notes||'')}`;
 openModal(existing?'Edit draft invoice':'Create invoice','Save a draft, then issue it to reserve a unique financial-year invoice number.',fields,async values=>{
  const lead=leadOf(values.leadId);if(!lead)throw Error('Select a valid customer.');
  const quote=values.quotationId?db.quotations.find(item=>item.id===values.quotationId):null;
  if(values.quotationId&&(!quote||!['Accepted','Converted to Project'].includes(normalizeQuotationStatus(quote.status))||quote.leadId!==lead.id))throw Error('Select an accepted quotation for the chosen customer.');
  const project=values.projectId?db.installations.find(item=>item.id===values.projectId&&item.leadId===lead.id):null;
  if(values.projectId&&!project)throw Error('Select a project linked to the chosen customer.');
  let items=quote?[invoiceItemFromQuotation(quote)]:parseInvoiceItems(values.items);
  if(!quote&&values.items.trim())items=parseInvoiceItems(values.items);
  const gstEnabled=values.gstEnabled==='yes';if(!gstEnabled)items=items.map(item=>({...item,gstRate:0}));
  if(invoice.invoiceType==='Tax Invoice'&&gstEnabled&&!settings.gstin.trim())throw Error('Configure the company GSTIN before issuing a GST tax invoice, or choose non-GST billing.');
  const totals=calculateInvoiceTotals(items,num(values.discountAmount),values.taxMode),saved={...totals,invoiceType:values.invoiceType,invoiceNo:'',status:'Draft',leadId:lead.id,projectId:project?.id||'',quotationId:quote?.id||'',assignedTo:lead.assignedTo,issueDate:values.issueDate,dueDate:values.dueDate,taxMode:values.taxMode,gstEnabled,seller:{name:companyName(),gstin:gstEnabled?settings.gstin||'':'',address:settings.address||'',state:settings.state||'',bankName:settings.bankName||'',bankAccount:settings.bankAccount||'',ifsc:settings.ifsc||''},paymentTerms:settings.paymentTerms||'',notes:values.notes||'',updatedAt:stamp()};
  if(!saved.items.length||saved.totalAmount<=0)throw Error('Invoice total must be greater than zero.');
  if(!isDemo&&!db.invoiceSettings?.tenantId){const defaults={...settings,tenantId:tenantId(),createdAt:stamp(),createdBy:uid()};await fb.api.setDoc(fb.api.doc(fb.store,'invoiceSettings',tenantId()),defaults,{merge:true});db.invoiceSettings=defaults}
  if(!existing){saved.createdAt=stamp();saved.createdBy=uid()}
  await writeRecord('invoices',saved,existing?.id)
 },existing?{recordType:'invoice',recordId:existing.id}:null)
}
async function issueInvoice(id){
 if(!canManageFinance())throw Error('Only authorized managers can issue invoices.');
 const invoice=db.invoices.find(item=>item.id===id);if(!invoice||invoice.status!=='Draft')throw Error('Only a saved draft can be issued.');
 if(invoice.invoiceType==='Tax Invoice'&&invoice.gstEnabled&&!db.invoiceSettings?.gstin)throw Error('Configure the company GSTIN before issuing a GST tax invoice.');
 if(isDemo){const year=String(financialYearStart(invoice.issueDate||today())),settings=db.invoiceSettings||defaultInvoiceSettings(),counter=num(settings.counters?.[year])+1,invoiceNo=formatInvoiceNumber(settings.invoicePrefix,counter,invoice.issueDate||today());settings.counters={...(settings.counters||{}),[year]:counter};invoice.invoiceNo=invoiceNo;invoice.status='Issued';invoice.issuedAt=stamp();invoice.issuedBy=uid();invoice.updatedAt=stamp();db.invoiceSettings=settings;saveDemo()}
 else{
  const {doc,runTransaction}=fb.api,invoiceRef=doc(fb.store,'invoices',id),settingsRef=doc(fb.store,'invoiceSettings',tenantId());let issuedInvoiceNo='';
  await runTransaction(fb.store,async transaction=>{const invoiceSnapshot=await transaction.get(invoiceRef);if(!invoiceSnapshot.exists()||invoiceSnapshot.data().status!=='Draft')throw Error('Invoice is no longer a draft. Refresh and retry.');const settingsSnapshot=await transaction.get(settingsRef);if(!settingsSnapshot.exists())throw Error('Configure invoice numbering and company details before issuing.');const data=invoiceSnapshot.data(),settings=settingsSnapshot.data(),year=String(financialYearStart(data.issueDate||today())),sequenceRef=doc(fb.store,'invoiceSequences',tenantId(),'years',year),sequenceSnapshot=await transaction.get(sequenceRef),counter=sequenceSnapshot.exists()?num(sequenceSnapshot.data().value)+1:1;issuedInvoiceNo=formatInvoiceNumber(settings.invoicePrefix,counter,data.issueDate||today());if(sequenceSnapshot.exists())transaction.update(sequenceRef,{value:counter,updatedAt:stamp()});else transaction.set(sequenceRef,{tenantId:tenantId(),financialYear:year,value:1,updatedAt:stamp()});transaction.update(invoiceRef,{invoiceNo:issuedInvoiceNo,financialYear:year,sequence:counter,status:'Issued',issuedAt:stamp(),issuedBy:uid(),updatedAt:stamp()})});
  const fresh=db.invoices.find(item=>item.id===id);fresh.invoiceNo=issuedInvoiceNo;fresh.financialYear=String(financialYearStart(invoice.issueDate||today()));fresh.status='Issued';fresh.issuedAt=stamp();fresh.issuedBy=uid();fresh.updatedAt=stamp();invoice.invoiceNo=issuedInvoiceNo;
 }
 await createHistory({recordType:'invoice',recordId:id,leadId:invoice.leadId,assignedTo:invoice.assignedTo,event:'Invoice issued',field:'status',fieldLabel:'Invoice status',previousValue:'Draft',newValue:'Issued'});
 await refresh();toast(`Invoice ${invoice.invoiceNo} issued.`);
}
async function cancelInvoice(id){
 if(!canManageFinance())throw Error('Only authorized managers can cancel invoices.');
 const invoice=db.invoices.find(item=>item.id===id);if(!invoice)throw Error('Invoice not found.');
 if(invoice.status!=='Draft')throw Error('Issued invoices cannot be cancelled here. Issue a credit note to adjust an issued invoice.');
 if(invoicePaid(invoice)>0)throw Error('An invoice with confirmed payments cannot be cancelled. Issue a credit note instead.');
 if(!confirm(`Cancel ${invoice.invoiceNo||'this draft invoice'}? Issued invoice numbers remain in the audit history.`))return;
 await writeRecord('invoices',{status:'Cancelled',cancelledAt:stamp(),cancelledBy:uid(),updatedAt:stamp()},id);
}
function openCreditNote(invoiceId){
 if(!canManageFinance()){toast('Only authorized managers can issue credit notes.',true);return}
 const candidates=visible(db.invoices).filter(invoice=>['Issued','Partially Paid','Paid','Overdue'].includes(invoiceStatus(invoice))),invoice=invoiceId?candidates.find(item=>item.id===invoiceId):candidates[0];
 if(!invoice){toast('Select an issued invoice before creating a credit note.',true);return}
 const available=Math.max(0,num(invoice.totalAmount)-invoiceCredits(invoice));
 openModal('Issue credit note',`Credit note against ${invoice.invoiceNo} · maximum ${money(available)}`,`${input('amount','Credit amount including tax (₹)','','number',true,`min="0.01" max="${available}" step="0.01"`)}${textarea('reason','Reason for credit note','')}`,async values=>{
  const amount=num(values.amount);if(amount<=0||amount>available)throw Error('Credit amount must be positive and no greater than the uncredited invoice total.');
  const note={invoiceId:invoice.id,invoiceNo:invoice.invoiceNo,leadId:invoice.leadId,assignedTo:invoice.assignedTo,totalAmount:amount,reason:values.reason.trim(),status:'Issued',issuedAt:stamp(),issuedBy:uid(),createdAt:stamp(),createdBy:uid()};
  if(!note.reason)throw Error('Enter the credit note reason.');
  await writeRecord('creditNotes',note)
 },null)
}
async function remindInvoice(id,channel){
 const invoice=db.invoices.find(item=>item.id===id);if(!invoice||invoiceOutstanding(invoice)<=0)throw Error('This invoice has no outstanding balance.');
 const lead=leadOf(invoice.leadId),settings=db.invoiceSettings||defaultInvoiceSettings(),message=(settings.reminderTemplate||'Hello {customer}, invoice {invoice} for {balance} is due on {dueDate}.').replaceAll('{customer}',lead?.customerName||'Customer').replaceAll('{invoice}',invoice.invoiceNo||'Invoice').replaceAll('{balance}',money(invoiceOutstanding(invoice))).replaceAll('{dueDate}',dateLabel(invoice.dueDate));
 if(channel==='WhatsApp'){const phone=String(lead?.phone||'').replace(/\D/g,'');if(phone.length<8)throw Error('Customer mobile number is missing or invalid.');window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener')}
 else{if(!lead?.email)throw Error('Customer email is not recorded on the lead.');window.open(`mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Payment reminder · ${invoice.invoiceNo}`)}&body=${encodeURIComponent(message)}`,'_blank','noopener')}
 await writeRecord('paymentReminders',{invoiceId:invoice.id,invoiceNo:invoice.invoiceNo,leadId:invoice.leadId,assignedTo:invoice.assignedTo,channel,status:'Opened',sentAt:stamp(),message,createdAt:stamp(),createdBy:uid()});
 toast('Reminder opened in your messaging app. Send it there to complete delivery.')
}
function shareInvoice(id,channel){
 const invoice=db.invoices.find(item=>item.id===id);if(!invoice||!invoice.invoiceNo)throw Error('Issue the invoice before sharing it.');
 const lead=leadOf(invoice.leadId),message=`Hello ${lead?.customerName||'Customer'}, please find invoice ${invoice.invoiceNo} for ${money(invoice.totalAmount)}. Outstanding balance: ${money(invoiceOutstanding(invoice))}. Please download the PDF in MySolarDesk and attach it before sending.`;
 if(channel==='WhatsApp'){const phone=String(lead?.phone||'').replace(/\D/g,'');if(phone.length<8)throw Error('Customer mobile number is missing or invalid.');window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener')}
 else{if(!lead?.email)throw Error('Customer email is not recorded on the lead.');window.open(`mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Invoice ${invoice.invoiceNo}`)}&body=${encodeURIComponent(message)}`,'_blank','noopener')}
}
function printInvoiceDocument(id){
 const invoice=db.invoices.find(item=>item.id===id);if(!invoice){toast('Invoice not found.',true);return}
 const lead=leadOf(invoice.leadId),seller=invoice.seller||{},logo=quotationLogoData(),status=invoiceStatus(invoice),rows=(invoice.items||[]).map(item=>`<tr><td><strong>${esc(item.description)}</strong></td><td>${num(item.quantity)}</td><td>${money(item.unitPrice)}</td><td>${invoice.gstEnabled?`${num(item.gstRate)}%`:'—'}</td><td>${money(num(item.lineTotal??item.quantity*item.unitPrice))}</td></tr>`).join(''),taxRows=!invoice.gstEnabled?'':invoice.taxMode==='igst'?`<div><span>IGST</span><strong>${money(invoice.igstAmount)}</strong></div>`:`<div><span>CGST</span><strong>${money(invoice.cgstAmount)}</strong></div><div><span>SGST</span><strong>${money(invoice.sgstAmount)}</strong></div>`,terms=[['Payment terms',invoice.paymentTerms],['Bank',`${seller.bankName||''}${seller.bankAccount?` · Account ${seller.bankAccount}`:''}${seller.ifsc?` · IFSC ${seller.ifsc}`:''}`]].filter(([,value])=>String(value||'').trim()),termMarkup=terms.map(([label,value])=>`<div class="quotation-term"><h3>${label}</h3><p>${esc(value)}</p></div>`).join(''),content=`<div class="solar-quotation"><header class="quotation-letterhead">${logo?`<img class="quotation-logo" src="${logo}" alt="${esc(companyName())} logo">`:''}<div class="quotation-company"><h2>${esc(seller.name||companyName())}</h2><p>${esc(seller.address||'')}${seller.gstin?` · GSTIN: ${esc(seller.gstin)}`:''}</p></div><div class="quotation-reference"><strong>INVOICE</strong><span>${esc(invoice.invoiceNo||'DRAFT')}</span><small>${esc(status)}</small></div></header><section class="quotation-hero"><div><p>${esc(invoice.invoiceType||'INVOICE')}</p><h1>Invoice for solar project</h1></div><div><span>TOTAL PAYABLE</span><strong>${money(invoice.totalAmount)}</strong></div></section><section class="quotation-parties"><div><span>BILL TO</span><h2>${esc(lead?.customerName||'Customer')}</h2><p>${esc(lead?.phone||'')}</p><p>${esc(lead?.city||'')}</p></div><div><span>INVOICE DETAILS</span><p>Invoice date: ${dateLabel(invoice.issueDate)}</p><p>Due date: ${dateLabel(invoice.dueDate)}</p><p>Place of supply: ${esc(lead?.city||seller.state||'—')}</p></div></section><section class="quotation-section"><div class="quotation-section-heading"><h2>Invoice items</h2><span>Goods and services supplied</span></div><table class="quotation-items"><thead><tr><th>Description</th><th>Qty</th><th>Unit rate</th><th>GST</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="quotation-totals"><div><span>Subtotal</span><strong>${money(invoice.subtotal)}</strong></div><div><span>Discount</span><strong>− ${money(invoice.discountAmount)}</strong></div><div><span>Taxable amount</span><strong>${money(invoice.taxableAmount)}</strong></div>${taxRows}<div class="quotation-grand-total"><span>Total payable</span><strong>${money(invoice.totalAmount)}</strong></div>${invoice.status!=='Draft'?`<div><span>Paid</span><strong>${money(invoicePaid(invoice))}</strong></div><div><span>Balance due</span><strong>${money(invoiceOutstanding(invoice))}</strong></div>`:''}</div></section>${invoice.notes?`<section class="quotation-section"><div class="quotation-section-heading"><h2>Notes</h2></div><p class="quotation-notes">${esc(invoice.notes)}</p></section>`:''}${terms.length?`<section class="quotation-section"><div class="quotation-section-heading"><h2>Payment information</h2></div><div class="quotation-terms">${termMarkup}</div></section>`:''}<footer class="quotation-acceptance quotation-acceptance-single"><div><strong>For ${esc(seller.name||companyName())}</strong><span>Authorized signatory</span></div></footer></div>`;
 openPrintWindow(`${invoice.invoiceNo||'Draft'} · ${invoice.invoiceType}`,content)
}
function printPaymentReceipt(id){
 const receipt=db.paymentReceipts.find(item=>item.id===id);if(!receipt){toast('Payment receipt not found.',true);return}
 const lead=leadOf(receipt.leadId),settings=db.invoiceSettings||defaultInvoiceSettings(),logo=quotationLogoData(),total=receipt.totalAmount??receipt.amount,invoice=db.invoices.find(item=>receipt.invoiceId&&item.id===receipt.invoiceId||receipt.invoiceNo&&item.invoiceNo===receipt.invoiceNo&&item.leadId===receipt.leadId),projectTotal=num(receipt.balanceBasisTotal??(invoice?invoice.totalAmount:contractValueForLead(receipt.leadId))),credits=num(receipt.balanceCredits??(invoice?invoiceCredits(invoice):0)),paidToDate=num(receipt.paidToDate??paidThroughReceipt(receipt,invoice)),outstanding=num(receipt.outstandingAmount??Math.max(0,projectTotal-credits-paidToDate)),summary=`<div class="quotation-totals"><div><span>${invoice?'Invoice total':'Project total'}</span><strong>${projectTotal>0?money(projectTotal):'—'}</strong></div>${credits?`<div><span>Credits issued</span><strong>− ${money(credits)}</strong></div>`:''}<div><span>Paid to date (including this payment)</span><strong>${money(paidToDate)}</strong></div><div class="quotation-grand-total"><span>Outstanding after this payment</span><strong>${projectTotal>0?money(outstanding):'—'}</strong></div></div>`;
 const historyPayments=invoice?orderedConfirmedPayments((db.payments||[]).filter(payment=>payment.invoiceId===invoice.id)):[];
 let runningPaid=0;
 const historyRows=historyPayments.map(payment=>{
  runningPaid+=num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount));
  const paymentReceipt=db.paymentReceipts.find(item=>item.paymentId===payment.id),historyPaid=num(paymentReceipt?.paidToDate??runningPaid),historyCredits=num(paymentReceipt?.balanceCredits??invoiceCredits(invoice)),historyOutstanding=num(paymentReceipt?.outstandingAmount??Math.max(0,num(invoice.totalAmount)-historyCredits-runningPaid));
  return `<tr><td>${dateLabel(payment.paymentDate)}</td><td>${esc(paymentReceipt?.receiptNo||'—')}</td><td>${esc(payment.paymentMode||'—')}<small>${esc(payment.referenceNo||'')}</small></td><td>${money(payment.totalAmount??num(payment.amount)+num(payment.gstAmount))}</td><td>${money(historyPaid)}</td><td>${money(historyOutstanding)}</td></tr>`
 }).join(''),paymentHistory=invoice?`<section class="quotation-section"><div class="quotation-section-heading"><h2>Invoice payment history</h2><span>Confirmed payments in date order</span></div><table class="quotation-items"><thead><tr><th>Date</th><th>Receipt</th><th>Mode / reference</th><th>Amount received</th><th>Paid to date</th><th>Balance after payment</th></tr></thead><tbody>${historyRows||'<tr><td colspan="6">No confirmed payments recorded.</td></tr>'}</tbody></table></section>`:'';
 const content=`<div class="solar-quotation"><header class="quotation-letterhead">${logo?`<img class="quotation-logo" src="${logo}" alt="${esc(companyName())} logo">`:''}<div class="quotation-company"><h2>${esc(companyName())}</h2><p>${esc(receipt.sellerAddress||settings.address||'')}</p></div><div class="quotation-reference"><strong>PAYMENT RECEIPT</strong><span>${esc(receipt.receiptNo)}</span><small>${dateLabel(receipt.paymentDate)}</small></div></header><section class="quotation-hero"><div><p>PAYMENT RECEIVED</p><h1>Thank you for your payment</h1></div><div><span>AMOUNT RECEIVED</span><strong>${money(total)}</strong></div></section><section class="quotation-parties"><div><span>RECEIVED FROM</span><h2>${esc(lead?.customerName||'Customer')}</h2><p>${esc(lead?.phone||'')}</p><p>${esc(lead?.city||'')}</p></div><div><span>PAYMENT DETAILS</span><p>Payment date: ${dateLabel(receipt.paymentDate)}</p><p>Payment mode: ${esc(receipt.paymentMode||'—')}</p><p>Reference: ${esc(receipt.referenceNo||'—')}</p></div></section><section class="quotation-section"><div class="quotation-section-heading"><h2>Payment allocation</h2><span>Receipt details</span></div><table class="quotation-items"><thead><tr><th>Payment against</th><th>Invoice</th><th>Receipt number</th><th>Amount received</th></tr></thead><tbody><tr><td><strong>${esc(receipt.invoiceNo||receipt.kind||'Project payment')}</strong></td><td>${esc(receipt.invoiceNo||'—')}</td><td>${esc(receipt.receiptNo)}</td><td><strong>${money(total)}</strong></td></tr></tbody></table>${summary}</section>${paymentHistory}<footer class="quotation-acceptance quotation-acceptance-single"><div><strong>For ${esc(companyName())}</strong><span>Authorized signatory</span></div></footer></div>`;
 openPrintWindow(`Receipt ${receipt.receiptNo}`,content)
}
function openPayment(existing,milestone){let p=existing||{};if(!existing?.id)p={...p,amount:'',totalAmount:''};if(!visible(db.leads).length){toast('Create a lead first.',true);return}if(existing?.id&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(existing.status))){toast('Confirmed payments are immutable. Use a credit note to adjust a related invoice.',true);return}const initialMilestoneId=milestone?.id||p.milestoneId||'',initialAmount=existing?.id?(p.totalAmount??p.amount??''):initialMilestoneId?nextPaymentAmountForEdit({milestoneId:initialMilestoneId}):'',invoiceOptions=[{id:'',name:'No linked invoice'},...visible(db.invoices).filter(item=>['Issued','Partially Paid','Overdue'].includes(invoiceStatus(item))).map(item=>({id:item.id,name:`${item.invoiceNo} · ${leadOf(item.leadId)?.customerName||'Customer'} · ${money(invoiceOutstanding(item))} due`}))],milestoneOptions=[{id:'',name:'No linked milestone'},...visible(db.paymentMilestones).map(item=>({id:item.id,name:`${leadOf(item.leadId)?.customerName||'Customer'} · ${item.name} · ${money(item.amount)}`}))],loanOptions=[{id:'',name:'No lender link'},...visible(db.loans).map(item=>({id:item.id,name:`${leadOf(item.leadId)?.customerName||'Customer'} · ${item.bank} · ${item.applicationNo||item.status}`}))],paymentStatuses=canManageFinance()?['Promised','Verified','Cancelled']:['Promised'];openModal(existing?.id?'Edit payment':'Record payment','Partial and full payments are supported. A receipt is generated when a manager confirms a payment.',`${existing?`<div class="full">${esc(leadOf(p.leadId)?.customerName||'')}</div>`:formLead()}${select('invoiceId','Invoice (optional)',invoiceOptions,p.invoiceId||'',false)}${select('milestoneId','Payment milestone (optional)',milestoneOptions,initialMilestoneId,false)}${select('loanId','Lender disbursement (optional)',loanOptions,p.loanId||'',false)}${select('kind','Payment milestone',['Advance','Before execution','After installation','Booking Advance','Material Dispatch','Commissioning','Final Payment','Other'],p.kind||milestone?.name||'Advance')}${input('amount','Amount received (₹)',initialAmount,'number',true,'min="0.01" step="0.01"')}${select('paymentMode','Payment mode',PAYMENT_MODES,p.paymentMode||'Bank transfer')}${input('paymentDate','Payment date',p.paymentDate||today(),'date',true)}${input('referenceNo','Transaction / UTR / cheque reference',p.referenceNo||'')}${input('supportingDocument','Supporting document URL / reference',p.supportingDocument||'')}${input('idempotencyKey','Transaction idempotency key',p.idempotencyKey||'','text',false,'autocomplete="off"')}${select('status','Payment status',paymentStatuses,normalizePaymentStatus(p.status||'Promised'))}`,async x=>{
 const status=normalizePaymentStatus(x.status);
 const invoice=x.invoiceId?db.invoices.find(item=>item.id===x.invoiceId):null,paymentMilestone=x.milestoneId?db.paymentMilestones.find(item=>item.id===x.milestoneId):null,loan=x.loanId?db.loans.find(item=>item.id===x.loanId):null,linkedLeadIds=[...new Set([invoice?.leadId,paymentMilestone?.leadId,loan?.leadId].filter(Boolean))];
 if(linkedLeadIds.length>1||existing?.leadId&&linkedLeadIds.some(id=>id!==existing.leadId)||!existing?.leadId&&x.leadId&&linkedLeadIds.length&&linkedLeadIds[0]!==x.leadId)throw Error('Choose a customer and linked invoice, milestone and lender from the same project.');
 const leadId=existing?.leadId||linkedLeadIds[0]||x.leadId,lead=leadOf(leadId),amount=num(x.amount),project=(db.installations||[]).find(item=>item.id===(invoice?.projectId||paymentMilestone?.projectId||existing?.projectId))||(db.installations||[]).find(item=>item.leadId===leadId);
 if(!lead)throw Error('Select a valid customer lead.');
 if(x.loanId&&!loan)throw Error('The selected lender record was not found.');
 if(amount<=0)throw Error('Payment amount must be greater than zero.');
 if(status==='Verified'&&!canManageFinance())throw Error('Only authorized managers can confirm payments.');
 if(status==='Cancelled'&&!canManageFinance())throw Error('Only authorized managers can cancel payments.');
 if(invoice&&invoice.leadId!==leadId)throw Error('The selected invoice belongs to a different customer.');
 if(invoice&&status==='Verified'&&amount>invoiceOutstanding(invoice)+num(existing?.totalAmount))throw Error('Payment exceeds the invoice outstanding balance.');
 if(x.milestoneId&&(!paymentMilestone||paymentMilestone.leadId!==leadId))throw Error('The selected milestone belongs to a different customer.');
 const projectPaymentKind=paymentMilestone?.name||x.kind;
 if(status==='Verified'&&!canCollectProjectPayment(projectPaymentKind,project)){
  const requiredStage=projectPaymentKind.toLowerCase().includes('material dispatch')?'Material Dispatch':'Commissioning';
  throw Error(`Confirm this payment only after the project has completed ${requiredStage}.`)
 }
 const milestonePaid=paymentMilestone?db.payments.filter(payment=>payment.milestoneId===paymentMilestone.id&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??payment.amount),0):0;
 if(paymentMilestone&&status==='Verified'&&amount>Math.max(0,num(paymentMilestone.amount)-milestonePaid+num(existing?.totalAmount)))throw Error('Payment exceeds the milestone outstanding balance.');
 const key=(x.idempotencyKey||existing?.idempotencyKey||(status==='Verified'?`PAY-${leadId}-${x.paymentMode}-${x.referenceNo||stamp()}-${Math.round(amount*100)}`:'')).trim();
 if(key&&['Verified','Received','Disbursed'].includes(status)){const duplicate=db.payments.find(payment=>payment.id!==existing?.id&&payment.idempotencyKey===key&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status)));if(duplicate)throw Error(`This transaction is already recorded as ${duplicate.id}.`)}
 if(x.loanId&&loan.leadId!==leadId)throw Error('The selected lender belongs to a different customer.');
 const bookingAdvance=['advance','booking advance'].includes(String(x.kind||'').trim().toLowerCase()),advanceOrder=bookingAdvance?bookingAdvanceOrderForLead(db.salesOrders||[],leadId,x.salesOrderId||existing?.salesOrderId):null,advanceQuote=advanceOrder?db.quotations.find(quote=>quote.id===advanceOrder.quotationId&&normalizeQuotationStatus(quote.status)==='Accepted'):null;
 if(bookingAdvance&&!advanceOrder)throw Error('Select the accepted quotation whose booking advance is being recorded.');
 const receivedTotal=amount,record={leadId,assignedTo:lead.assignedTo,kind:x.kind,invoiceId:invoice?.id||'',invoiceNo:invoice?.invoiceNo||'',projectId:project?.id||'',milestoneId:paymentMilestone?.id||'',loanId:loan?.id||'',lender:loan?.bank||'',salesOrderId:advanceOrder?.id||existing?.salesOrderId||'',quotationId:advanceQuote?.id||existing?.quotationId||'',amount:receivedTotal,amountReceivedRecorded:true,gstRate:0,gstAmount:0,totalAmount:receivedTotal,paymentMode:x.paymentMode,paymentDate:x.paymentDate,referenceNo:x.referenceNo.trim(),supportingDocument:x.supportingDocument.trim(),idempotencyKey:key,status,updatedAt:stamp()};
 if(status==='Verified'){record.verifiedAt=existing?.verifiedAt||stamp();record.verifiedBy=existing?.verifiedBy||uid()}
 if(!existing?.id){record.createdAt=stamp();record.createdBy=uid()}
 const paymentId=await writeRecord('payments',record,existing?.id);
 if(status==='Verified'){
  let receipt=db.paymentReceipts.find(item=>item.paymentId===paymentId);
  if(!receipt){
   const balanceBasisTotal=invoice?num(invoice.totalAmount):contractValueForLead(leadId),balanceCredits=invoice?invoiceCredits(invoice):0,paidToDate=invoice?invoicePaid(invoice):verifiedPaymentsForLead(leadId).reduce((sum,payment)=>sum+num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)),0),receiptData={paymentId,receiptNo:invoice?nextInvoiceReceiptNumber(invoice):`RCPT-${paymentId}`,invoiceId:invoice?.id||'',invoiceNo:invoice?.invoiceNo||'',leadId,assignedTo:lead.assignedTo,amount:receivedTotal,totalAmount:receivedTotal,balanceBasisTotal,balanceCredits,paidToDate,outstandingAmount:Math.max(0,balanceBasisTotal-balanceCredits-paidToDate),paymentMode:x.paymentMode,paymentDate:x.paymentDate,referenceNo:x.referenceNo.trim(),sellerAddress:db.invoiceSettings?.address||'',createdAt:stamp(),createdBy:uid()};
   const receiptId=await writeRecord('paymentReceipts',receiptData);receipt=db.paymentReceipts.find(item=>item.id===receiptId);await writeRecord('payments',{receiptId,updatedAt:stamp()},paymentId)
  }
  if(paymentMilestone){const paidAfter=milestonePaid+receivedTotal;await writeRecord('paymentMilestones',{status:paidAfter>=num(paymentMilestone.amount)?'Paid':'Partially Paid',paidAmount:paidAfter,updatedAt:stamp()},paymentMilestone.id)}
  for(const quote of (db.quotations||[]).filter(item=>item.leadId===leadId&&normalizeQuotationStatus(item.status)==='Accepted')){
   const order=(db.salesOrders||[]).find(item=>item.quotationId===quote.id);
   if(order)await ensureProjectForAcceptedQuotation(quote,order)
  }
 }
},existing?.id?{recordType:'collection',recordId:existing.id}:null);
 const form=$('#modal-form'),leadControl=form?.elements.namedItem('leadId'),milestoneControl=form?.elements.namedItem('milestoneId'),linkedRecords={invoiceId:db.invoices||[],milestoneId:db.paymentMilestones||[],loanId:db.loans||[]};
 const advanceLabel=document.createElement('label'),advanceControl=document.createElement('select');advanceLabel.append(document.createTextNode('Booking advance for quotation'));advanceControl.name='salesOrderId';advanceControl.append(new Option('Select accepted quotation',''));for(const order of db.salesOrders||[]){const quote=db.quotations.find(item=>item.id===order.quotationId);if(order.status!=='Advance Pending'||normalizeQuotationStatus(quote?.status)!=='Accepted')continue;advanceControl.append(new Option(`${leadOf(order.leadId)?.customerName||'Customer'} · ${quotationReference(quote)} · ${money(order.contractValue)}`,order.id))}advanceControl.value=p.salesOrderId||'';advanceLabel.append(advanceControl);form?.elements.namedItem('kind')?.closest('label')?.after(advanceLabel);
 const refreshMilestoneOptions=()=>{if(!milestoneControl)return;const invoice=db.invoices.find(item=>item.id===form.elements.namedItem('invoiceId')?.value),leadId=invoice?.leadId||leadControl?.value||existing?.leadId||milestone?.leadId,options=paymentMilestonesForInvoice(visible(db.paymentMilestones),invoice,leadId),selected=options.find(item=>item.id===milestoneControl.value);milestoneControl.replaceChildren(new Option('No linked milestone',''),...options.map(item=>new Option(`${leadOf(item.leadId)?.customerName||'Customer'} · ${item.name} · ${money(item.amount)}`,item.id)));milestoneControl.value=selected?.id||''};
 const clearMismatchedLinks=()=>{const leadId=leadControl?.value||existing?.leadId||milestone?.leadId;if(leadId)for(const [name,records] of Object.entries(linkedRecords)){const control=form.elements.namedItem(name),record=records.find(item=>item.id===control?.value);if(record&&record.leadId!==leadId)control.value=''}refreshMilestoneOptions()};
 leadControl?.addEventListener('change',clearMismatchedLinks);
 for(const [name,records] of Object.entries(linkedRecords)){form.elements.namedItem(name)?.addEventListener('change',event=>{const record=records.find(item=>item.id===event.target.value);if(record&&leadControl)leadControl.value=record.leadId;clearMismatchedLinks()})}
 if(existing?.id){const updateNextAmount=()=>{const payment={...existing,kind:form.elements.namedItem('kind').value,milestoneId:milestoneControl?.value||'',salesOrderId:advanceControl.value};form.elements.namedItem('amount').value=String(nextPaymentAmountForEdit(payment))};milestoneControl?.addEventListener('change',updateNextAmount);form.elements.namedItem('kind')?.addEventListener('change',updateNextAmount);advanceControl.addEventListener('change',updateNextAmount)}
 else milestoneControl?.addEventListener('change',()=>{const amountControl=form.elements.namedItem('amount');amountControl.value=milestoneControl.value?String(nextPaymentAmountForEdit({milestoneId:milestoneControl.value})):''});
 refreshMilestoneOptions();
}
function suggestedTeamUid(team){const companySlug=String(companyName()).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'')||'company',roles=new Set(teamRoles(team)),members=(db.users||[]).filter(user=>roles.has(user.role)),usedIds=new Set((db.users||[]).map(user=>String(user.id||'').toLowerCase()));let sequence=members.length+1,candidate='';do{const suffix=`_${team}_${sequence++}`;candidate=`${companySlug.slice(0,128-suffix.length)}${suffix}`}while(usedIds.has(candidate.toLowerCase()));return candidate}
function openTeam(existing){const team=currentPage==='salesTeam'?'sales':'project',roles=teamRoles(team),member=memberRole(team);if(!canManageTeam(team)||existing&&(!superAdmin()&&!roles.includes(existing.role)||!businessManager()&&existing.role!==member))return;const editableRoles=superAdmin()?['business_owner',...roles]:businessManager()?roles:[member],options=editableRoles.filter(role=>canonicalRole(existing?.role)===role||activeRoleCount(role,db.users,existing?.active===true?existing.id:'')<planRoleLimit(role)).map(role=>({id:role,name:roleLabel(role)})),u=existing||{};openModal(existing?'Manage team member':'Add team member',existing?'Update the team member profile and access.':'A suggested UID is prefilled; create the Firebase Authentication account with that exact UID before saving.',`${input('id','Firebase Authentication UID',u.id||suggestedTeamUid(team),'text',true,existing?'readonly':'')}${input('name','Employee name',u.name||'','text',true)}${input('email','Login email',u.email||'','email',true)}${select('role','Team role',options,u.role||member)}${select('active','Account access',[{id:'true',name:'Active'},{id:'false',name:'Disabled'}],String(u.active??true))}`,async x=>{await upsertUser({name:x.name,email:x.email,role:x.role,active:x.active==='true'},x.id)})}
function csvExport(){const headers=['Customer','Mobile','City','Category','kWp','EB Bill','Lead source','Stage','Salesperson','Next follow-up','Quoted value','Notes'];const records=visible(db.leads).map(l=>[l.customerName,l.phone,l.city,l.category,l.capacityKw,l.monthlyBill,l.source,l.stage,personOf(l.assignedTo),l.nextFollowUp,amountOf(l),l.notes]);let csv=[headers,...records].map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');let blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'}),url=URL.createObjectURL(blob);let a=document.createElement('a');a.href=url;a.download='MySolarDesk_Leads_'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),500)}
function openPrintWindow(title,content){
 const root=$('#modal-root');
 root.innerHTML=`<div class="modal-layer print-preview-layer"><section class="print-preview-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header class="print-preview-actions"><h2>${esc(title)}</h2><button class="btn subtle" type="button" data-print-close>Close</button><button class="btn primary" type="button" data-print-now>Print / Save as PDF</button></header><article class="print-document">${content}<p class="print-disclaimer">Generated from My Solar Desk. Verify tax and subsidy details before issuing.</p></article></section></div>`;
 root.querySelector('[data-print-close]').addEventListener('click',closeModal);
 root.querySelector('.print-preview-layer').addEventListener('click',event=>{if(event.target.classList.contains('print-preview-layer'))closeModal()});
 root.querySelector('[data-print-now]').addEventListener('click',()=>window.print())
}
function printQuote(id){
 if(!featurePageAllowed('quotationPreview')){toast('Quotation features are no longer available.',true);return}
 const savedQuote=db.quotations.find(item=>item.id===id);if(!savedQuote){toast('Quotation not found.',true);return}const quote={...savedQuote,id:quotationReference(savedQuote)}
 const lead=leadOf(quote.leadId),customerName=quote.customerDetailsSnapshot?.customerName||lead?.customerName||'Customer',customerPhone=quote.customerDetailsSnapshot?.phone||lead?.phone||'',companyProfile={companyName:db.workspace?.name||companyName(),...(db.workspace?.companyProfile||{}),...(quote.companyProfileSnapshot||{})},companyContact=[companyProfile.address,companyProfile.phone,companyProfile.email,companyProfile.gstin?`GSTIN: ${companyProfile.gstin}`:''].filter(Boolean).join(' · '),lines=quote.lineItems?.length?quote.lineItems:[{productName:quote.productName||quote.systemType,quantity:quote.quantity||1,unitPrice:quote.unitPrice??quote.taxableValue??quote.price}],totals=calculateSolarQuoteTotals(lines,num(quote.gstRate??DEFAULT_GST_RATE)),taxableValue=num(quote.taxableValue??totals.taxableValue),gstAmount=num(quote.gstAmount??totals.gstAmount),gross=num(quote.price??totals.price),centralSubsidy=num(quote.centralSubsidy),stateSubsidy=num(quote.stateSubsidy),customerPayable=num(quote.customerPayable??gross),effectiveInvestment=num(quote.effectiveInvestment??Math.max(0,customerPayable-centralSubsidy-stateSubsidy)),logo=quotationLogoData(),terms=[['Terms and conditions',quote.termsAndConditions],['Payment terms',quote.paymentTerms],['Customer scope',quote.customerScope],['Company scope',quote.companyScope],['Exclusions',quote.exclusions],['Warranty',quote.warranty],['Bank details',quote.bankDetails]].filter(([,value])=>String(value||'').trim()),termMarkup=terms.map(([label,value])=>`<div class="quotation-term"><h3>${label}</h3><p>${esc(value)}</p></div>`).join('');
 const rows=lines.map(item=>{
  const packageRow=`<tr><td><strong>${esc(item.productName||'Solar project item')}</strong></td><td>${num(item.quantity)}${item.unit?` ${esc(item.unit)}`:''}</td><td>${money(num(item.quantity)*num(item.unitPrice))}</td></tr>`;
  const componentRows=item.components?.length?item.components.map((component,index)=>{
   const description=solarKitComponentPrintDescription(component,index),rate=num(component.customerUnitPrice),amount=rate*num(component.quantity);
   const detail=quote.quoteMode==='material-master'?rate>0?` · Unit rate ${money(rate)}`:component.included?' · Included':' · Rate unavailable':'';
   return `<tr class="quotation-component-row"><td>${esc(description)}${esc(detail)}</td><td>${component.quantity?`${esc(component.quantity)}${component.uom?` ${esc(component.uom)}`:''}`:'—'}</td><td>${quote.quoteMode==='material-master'&&rate>0?money(amount):'—'}</td></tr>`;
  }).join(''):'';
  return packageRow+componentRows;
 }).join('');
 const taxRows=(quote.gstBreakdown||[]).filter(item=>num(item.taxableValue)>0).map(item=>`<div><span>${esc(item.name)} · ${num(item.allocationPercent)}% allocation at ${num(item.gstRate)}%</span><strong>${money(item.taxAmount)}</strong></div>`).join('');
 const comparison=quote.comparisonOptions?.length?`<section class="quotation-section"><div class="quotation-section-heading"><h2>Package comparison</h2><span>Customer prices include configured GST</span></div><table class="quotation-items"><thead><tr><th>Package</th><th>System / structure</th><th>Customer price</th><th>Subsidy estimate</th><th>Net investment estimate</th></tr></thead><tbody>${quote.comparisonOptions.map(option=>`<tr><td><strong>${esc(option.category?.name||'Solar package')}</strong></td><td>${esc(option.system?.name||'')} · ${esc(option.structure?.name||'')}</td><td>${money(option.total)}</td><td>${money(option.subsidy?.amount)}</td><td><strong>${money(Math.max(0,num(option.total)-num(option.subsidy?.amount)))}</strong></td></tr>`).join('')}</tbody></table></section>`:'';
 const alternativeBom=quote.comparisonOptions?.length?quote.comparisonOptions.filter(option=>option.category?.id!==quote.kitCategoryId).map(option=>`<section class="quotation-section"><div class="quotation-section-heading"><h2>${esc(option.category?.name||'Alternative')} option · Bill of materials</h2><span>${esc(option.bomTemplate?.name||'Configured BOM')}</span></div>${option.materials?.length?`<table class="quotation-items"><thead><tr><th>Material</th><th>Make / capacity</th><th>Quantity</th></tr></thead><tbody>${option.materials.map(item=>`<tr><td>${esc(item.description||'')}</td><td>${esc([item.make,item.capacity].filter(Boolean).join(' · '))}</td><td>${esc(item.quantity)}${item.uom?` ${esc(item.uom)}`:''}</td></tr>`).join('')}</tbody></table>`:'<p class="quotation-notes">No BOM materials were configured for this option.</p>'}</section>`).join(''):'';
 const paymentPlan=quote.paymentPlan?.length?`<section class="quotation-section"><div class="quotation-section-heading"><h2>Payment milestones</h2></div><table class="quotation-items"><thead><tr><th>Milestone</th><th>Contract share</th><th>Amount</th></tr></thead><tbody>${quote.paymentPlan.map(item=>`<tr><td>${esc(item.name)}</td><td>${num(item.percent)}%</td><td>${money(item.amount)}</td></tr>`).join('')}</tbody></table></section>`:'';
 const content=`<div class="solar-quotation"><header class="quotation-letterhead">${logo?`<img class="quotation-logo" src="${logo}" alt="${esc(companyProfile.companyName)} logo">`:''}<div class="quotation-company"><h2>${esc(companyProfile.companyName)}</h2><p>${esc(companyContact||'Solar EPC quotation')}</p></div><div class="quotation-reference"><strong>QUOTATION</strong><span>${esc(quote.id)}</span><small>${quote.version?`Version ${num(quote.version)} · `:''}${dateLabel(today())}</small></div></header><section class="quotation-hero"><div><p>ROOFTOP SOLAR PROPOSAL</p><h1>${fmtKw(quote.capacityKw)} ${esc(quote.systemType||'On-grid')} Solar EPC</h1></div><div><span>VALID UNTIL</span><strong>${dateLabel(quote.validUntil)}</strong></div></section><section class="quotation-parties"><div><span>CUSTOMER / BILL TO</span><h2>${esc(customerName)}</h2><p>${esc(customerPhone)}</p><p>${esc(lead?.city||'')}</p></div><div><span>INSTALLATION / SITE</span><h2>${esc(lead?.city||'Solar project site')}</h2><p>System type: ${esc(quote.systemType||'On-grid')}</p><p>DC array capacity: ${fmtKw(quote.capacityKw)}</p>${quote.configurationSnapshot?.structure?.name?`<p>Structure / scope: ${esc(quote.configurationSnapshot.structure.name)}</p>`:''}</div></section><section class="quotation-metrics"><div><span>DC ARRAY</span><strong>${fmtKw(quote.capacityKw)}</strong></div><div><span>SYSTEM TYPE</span><strong>${esc(quote.systemType||'On-grid')}</strong></div><div><span>PRICE INCLUDING GST</span><strong>${money(gross)}</strong></div></section>${comparison}${alternativeBom}<section class="quotation-section"><div class="quotation-section-heading"><h2>Material / Work</h2><span>Project components and package amount</span></div><table class="quotation-items"><thead><tr><th>Material / work</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table><div class="quotation-totals"><div><span>Taxable value</span><strong>${money(taxableValue)}</strong></div><div><span>GST (${num(quote.gstRate??DEFAULT_GST_RATE).toFixed(2)}%)</span><strong>${money(gstAmount)}</strong></div>${taxRows}<div><span>Central subsidy estimate</span><strong>− ${money(centralSubsidy)}</strong></div><div><span>State subsidy estimate</span><strong>− ${money(stateSubsidy)}</strong></div><div class="quotation-grand-total"><span>Customer payable to company</span><strong>${money(customerPayable)}</strong></div><div><span>Estimated net investment after subsidy</span><strong>${money(effectiveInvestment)}</strong></div><small>Subsidy is an estimate and is subject to scheme eligibility and approval. It is not deducted from the company amount payable.</small></div></section>${paymentPlan}<section class="quotation-section"><div class="quotation-section-heading"><h2>Scope / inclusions</h2></div><p class="quotation-notes">${esc(quote.notes||'Refer to the listed material and work items.')}</p></section>${terms.length?`<section class="quotation-section"><div class="quotation-section-heading"><h2>Terms and conditions</h2></div><p class="quotation-validity">This quotation is valid until ${dateLabel(quote.validUntil)}.</p><div class="quotation-terms">${termMarkup}</div></section>`:`<section class="quotation-section"><div class="quotation-section-heading"><h2>Terms and conditions</h2></div><p class="quotation-validity">This quotation is valid until ${dateLabel(quote.validUntil)}.</p></section>`}<footer class="quotation-acceptance"><div><strong>For ${esc(companyProfile.companyName)}</strong><span>${esc(quote.authorizedSignatory||companyProfile.authorizedSignatory||'Authorized signatory')}</span></div><div><strong>Customer acceptance</strong><span>Name / signature / date</span></div></footer></div>`;
 openPrintWindow(`Quotation ${quote.id}`,content)
}
function printInvoice(id){
 const payment=db.payments.find(item=>item.id===id);if(!payment){toast('Payment record not found.',true);return}
 const lead=leadOf(payment.leadId),taxable=num(payment.amount),gst=num(payment.gstAmount??taxable*num(payment.gstRate)/100),total=taxable+gst,logo=quotationLogoData(),settings=db.invoiceSettings||defaultInvoiceSettings(),content=`<div class="solar-quotation"><header class="quotation-letterhead">${logo?`<img class="quotation-logo" src="${logo}" alt="${esc(companyName())} logo">`:''}<div class="quotation-company"><h2>${esc(companyName())}</h2><p>${esc(settings.address||'')}${payment.gstin?` · GSTIN: ${esc(payment.gstin)}`:''}</p></div><div class="quotation-reference"><strong>INVOICE</strong><span>${esc(payment.invoiceNo||payment.id)}</span><small>${dateLabel(payment.paymentDate||payment.dueDate)}</small></div></header><section class="quotation-hero"><div><p>PROJECT PAYMENT</p><h1>${esc(payment.kind||'Solar project payment')}</h1></div><div><span>INVOICE TOTAL</span><strong>${money(total)}</strong></div></section><section class="quotation-parties"><div><span>BILL TO</span><h2>${esc(lead?.customerName||'Customer')}</h2><p>${esc(lead?.phone||'')}</p><p>${esc(lead?.city||'')}</p></div><div><span>INVOICE DETAILS</span><p>Invoice number: ${esc(payment.invoiceNo||payment.id)}</p><p>Invoice date: ${dateLabel(payment.paymentDate||payment.dueDate)}</p></div></section><section class="quotation-section"><div class="quotation-section-heading"><h2>Invoice items</h2><span>Solar project payment</span></div><table class="quotation-items"><thead><tr><th>Description</th><th>Taxable value</th><th>CGST</th><th>SGST</th><th>Total</th></tr></thead><tbody><tr><td><strong>${esc(payment.kind||'Solar project payment')}</strong></td><td>${money(taxable)}</td><td>${money(gst/2)}</td><td>${money(gst/2)}</td><td><strong>${money(total)}</strong></td></tr></tbody></table><div class="quotation-totals"><div><span>Taxable amount</span><strong>${money(taxable)}</strong></div><div><span>GST</span><strong>${money(gst)}</strong></div><div class="quotation-grand-total"><span>Invoice total</span><strong>${money(total)}</strong></div></div></section><footer class="quotation-acceptance quotation-acceptance-single"><div><strong>For ${esc(companyName())}</strong><span>Authorized signatory</span></div></footer></div>`;
 openPrintWindow(`Invoice ${payment.invoiceNo||payment.id}`,content)
}
function exportReport(){
 const sources=new Map();for(const lead of visible(db.leads)){const key=lead.source||'Other',item=sources.get(key)||{leads:0,won:0};item.leads++;if(lead.stage==='Won')item.won++;sources.set(key,item)}
 const csv=[['Source','Leads','Won','Conversion'],...sources.entries().map(([source,item])=>[source,item.leads,item.won,`${item.leads?Math.round(item.won/item.leads*100):0}%`]),['',''],['Pipeline stage','Leads','Quoted value'],...STAGES.map(stage=>{const leads=visible(db.leads).filter(l=>l.stage===stage);return [stage,leads.length,leads.reduce((sum,l)=>sum+amountOf(l),0)]})].map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})),link=document.createElement('a');link.href=url;link.download=`MySolarDesk_Sales_Report_${today()}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),500)
}
function exportFinanceReport(){
 const rows=[['Record type','Reference','Customer','Date','Status','Amount','Paid','Outstanding','Tax','Payment mode','Transaction reference']];
 for(const invoice of visible(db.invoices||[]))rows.push(['Invoice',invoice.invoiceNo||'Draft',leadOf(invoice.leadId)?.customerName||'',invoice.issueDate||'',invoiceStatus(invoice),num(invoice.totalAmount),invoicePaid(invoice),invoiceOutstanding(invoice),num(invoice.taxAmount),'','']);
 for(const payment of visible(db.payments||[]))rows.push(['Payment',payment.invoiceNo||payment.id,leadOf(payment.leadId)?.customerName||'',payment.paymentDate||payment.dueDate||'',normalizePaymentStatus(payment.status),num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)),['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))?num(payment.totalAmount??num(payment.amount)+num(payment.gstAmount)):0,'',num(payment.gstAmount),payment.paymentMode||'',payment.referenceNo||'']);
 const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})),link=document.createElement('a');link.href=url;link.download=`MySolarDesk_Finance_${today()}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),500)
}
function mainAction(){const map={dashboard:()=>openLead(),leads:()=>openLead(),followups:()=>openFollowup(),surveys:()=>openFeatureRecord('survey'),quotations:()=>goPage('quotationPreview'),installations:()=>openInstallation(),subsidies:()=>openSubsidyClaim(),invoices:()=>openInvoice(),payments:()=>openPayment(),loans:()=>openFeatureRecord('loan'),inventory:()=>openFeatureRecord('inventory'),afterSales:()=>openFeatureRecord('amc'),salesTeam:()=>openTeam(),projectTeam:()=>openTeam(),subscription:()=>goPage('subscription')};map[currentPage]?.()}
document.querySelectorAll('.nav-item').forEach(b=>b.addEventListener('click',()=>goPage(b.dataset.page)));
$('#demo-plan-chooser').addEventListener('click',e=>{const option=e.target.closest('[data-demo-plan]');if(option)chooseDemoPlan(option.dataset.demoPlan)});
$('#top-avatar').addEventListener('click',()=>goPage('profile'));
const globalSearchInput=$('#global-search-input'),globalSearchResults=$('#global-search-results');globalSearchInput.addEventListener('input',renderGlobalSearch);globalSearchInput.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){globalSearchResults.querySelector('[data-global-search-type]')?.focus();e.preventDefault()}else if(e.key==='Enter'){globalSearchResults.querySelector('[data-global-search-type]')?.click();e.preventDefault()}else if(e.key==='Escape')closeGlobalSearch()});globalSearchResults.addEventListener('click',e=>{const result=e.target.closest('[data-global-search-type]');if(result)openGlobalSearchResult(result.dataset.globalSearchType,result.dataset.globalSearchId)});document.addEventListener('click',e=>{if(!e.target.closest('#global-search'))closeGlobalSearch()});
$('#modal-root').addEventListener('click',async e=>{
 const openSubsidy=e.target.closest('[data-open-subsidy-tracking]');
 if(openSubsidy){const project=(db.installations||[]).find(item=>item.id===openSubsidy.dataset.openSubsidyTracking);if(project)openProjectSubsidy(project);return}
 const newSubsidy=e.target.closest('[data-new-subsidy-claim]');
 if(newSubsidy){const project=(db.installations||[]).find(item=>item.id===newSubsidy.dataset.newSubsidyClaim);if(project)openSubsidyClaim(project);return}
 const editSubsidy=e.target.closest('[data-edit-subsidy-claim]');
 if(editSubsidy){const claim=(db.subsidyClaims||[]).find(item=>item.id===editSubsidy.dataset.editSubsidyClaim),project=claim&&(db.installations||[]).find(item=>item.id===claim.projectId);if(project)openSubsidyClaim(project,claim);return}
 const addSubsidyReceipt=e.target.closest('[data-add-subsidy-receipt]');
 if(addSubsidyReceipt){const claim=(db.subsidyClaims||[]).find(item=>item.id===addSubsidyReceipt.dataset.addSubsidyReceipt);if(claim)openSubsidyReceipt(claim);return}
 const reverseSubsidy=e.target.closest('[data-reverse-subsidy-receipt]');
 if(reverseSubsidy){
  const receipt=(db.subsidyReceipts||[]).find(item=>item.id===reverseSubsidy.dataset.reverseSubsidyReceipt),project=receipt&&(db.installations||[]).find(item=>item.id===receipt.projectId);
  if(!receipt||!project)return;
  if((db.subsidyReceipts||[]).some(item=>item.receiptId===receipt.id)){toast('This receipt already has a reversal.',true);return}
  const reason=window.prompt('Reason for reversing this receipt:');if(!reason)return;
  try{
   const adjustment=reverseSubsidyReceipt(receipt,{reason,reversedBy:uid(),reversedAt:stamp()});
   await writeRecord('subsidyReceipts',{...adjustment,assignedTo:receipt.assignedTo,recordedBy:uid(),createdAt:stamp()},'');
   const claim=(db.subsidyClaims||[]).find(item=>item.id===receipt.claimId);
   if(claim)await writeRecord('subsidyClaims',{status:deriveSubsidyStatus(claim,db.subsidyReceipts||[]),version:num(claim.version)+1,updatedAt:stamp(),updatedBy:uid()},claim.id);
   openProjectSubsidy(project);
  }catch(error){toast(error.message||'Unable to reverse receipt.',true)}
  return;
 }
 const openPortals=e.target.closest('[data-open-portal-tracking]');
 if(openPortals){const project=(db.installations||[]).find(item=>item.id===openPortals.dataset.openPortalTracking);if(project)openPortalTracking(project);return}
 const newPortal=e.target.closest('[data-new-portal-application]');
 if(newPortal){const project=(db.installations||[]).find(item=>item.id===newPortal.dataset.newPortalApplication);if(project)openPortalApplication(project);return}
 const editPortal=e.target.closest('[data-edit-portal-application]');
 const resubmitPortal=e.target.closest('[data-resubmit-portal-application]');
 if(editPortal||resubmitPortal){const id=(editPortal||resubmitPortal).dataset.editPortalApplication||(editPortal||resubmitPortal).dataset.resubmitPortalApplication,application=(db.portalApplications||[]).find(item=>item.id===id),project=application&&(db.installations||[]).find(item=>item.id===application.projectId);if(project)openPortalApplication(project,editPortal?application:null,resubmitPortal?application:null);return}
 const portalHistory=e.target.closest('[data-view-portal-history]');if(portalHistory){openPortalHistory(portalHistory.dataset.viewPortalHistory);return}
 const generate=e.target.closest('[data-generate-document]');
 if(generate){openDocumentGeneration(generate.dataset.generateDocument);return}
 const revoke=e.target.closest('[data-revoke-upload-grant]');
 if(revoke){
  if(!isDemo)throw Error('Grant revocation requires the trusted backend.');
  const grant=(db.customerUploadGrants||[]).find(row=>row.id===revoke.dataset.revokeUploadGrant);
  if(!grant)return;
  grant.revokedAt=stamp();grant.status='REVOKED';grant.updatedAt=stamp();
  db.uploadGrantEvents.push(createUploadGrantEvent(grant.id,'REVOKED',{}));
  saveDemo();toast('Customer upload link revoked immediately.');closeModal();return;
 }
 const download=e.target.closest('[data-document-download]');
 if(download){
  const version=(db.documentVersions||[]).find(row=>row.id===download.dataset.documentDownload);
  if(!version)return;
  try{
   const link=createExpiringDownload(version,uid(),300);
   await createHistory({recordType:'project',recordId:version.itemId,event:'Restricted document download requested',comment:`Version ${version.versionNo}; signed link expires ${link.expiresAt}`});
   toast(`Signed download expires ${new Date(link.expiresAt).toLocaleTimeString()}. Demo link: ${link.url}`);
  }catch(error){toast(error.message||'Download unavailable.',true)}
  return;
 }
 const deleteButton=e.target.closest('[data-document-delete]');
 if(deleteButton){
  if(!businessManager())return;
  const reason=window.prompt('Deletion reason:');
  if(!reason)return;
  const version=(db.documentVersions||[]).find(row=>row.id===deleteButton.dataset.documentDelete);
  if(!version)return;
  if(!isDemo)throw Error('Deletion requires a trusted retention/hold check.');
  if(version.hold){toast('This version is under legal hold.',true);return}
  version.deletedAt=stamp();version.deletedBy=uid();version.deletionReason=reason;
  if(version.current){const item=(db.checklistItems||[]).find(row=>row.id===version.itemId);if(item)item.status='PENDING'}
  await createHistory({recordType:'project',recordId:version.itemId,event:'Document version deleted',comment:`Version ${version.versionNo}: reason recorded; content metadata retained`});
  saveDemo();toast('Document version removed after retention checks.');closeModal();return;
 }
 const upload=e.target.closest('[data-documentation-upload]');
 const verify=e.target.closest('[data-documentation-verify]');
 const waive=e.target.closest('[data-documentation-waive]');
 if(!upload&&!verify&&!waive)return;
 const itemId=(upload||verify||waive).dataset.documentationUpload||(upload||verify||waive).dataset.documentationVerify||(upload||verify||waive).dataset.documentationWaive;
 const item=(db.checklistItems||[]).find(row=>row.id===itemId);
 if(!item)return;
 try{
  let updated,review=null;
  if(upload){
   openDocumentUploadModal(item);
   return;
  }else if(verify){
   const version=(db.documentVersions||[]).filter(row=>row.itemId===item.id).sort((a,b)=>num(b.versionNo)-num(a.versionNo)).find(row=>row.current&&row.scanStatus==='CLEAN');
   if(!version){toast('Only a clean, current uploaded version can be reviewed.',true);return}
   const decision=window.prompt('Review decision: APPROVE or REJECT','APPROVE')?.trim().toUpperCase();
   if(!decision)return;
   let reasonCode='',comment='';
   if(decision==='REJECT'){
    reasonCode=window.prompt('Rejection reason code (e.g. BLURRY, WRONG_DOCUMENT, EXPIRED):','BLURRY')?.trim();
    comment=window.prompt('Required rejection comment:','')?.trim();
   }
   review=reviewDocumentVersion(version,decision,reasonCode,comment,uid(),version.versionNo,true);
   if(isDemo){db.documentReviews.push(review);if(decision==='APPROVE')version.current=true;else version.rejected=true}
   updated=transitionChecklistItem(item,decision==='APPROVE'?'VERIFY':'REJECTED',{expectedVersion:item.version});
  }else{
   const reason=window.prompt('Approved waiver reason:');
   if(!reason)return;
   updated=transitionChecklistItem(item,'WAIVE',{expectedVersion:item.version,reason,approver:uid()});
  }
  updated.updatedAt=stamp();updated.updatedBy=uid();updated.tenantId=tenantId();
  if(isDemo){
   Object.assign(item,updated);saveDemo();
  }else{
   if(review)await writeRecord('documentReviews',review,review.id);
   await writeRecord('checklistItems',updated,item.id);
   await refresh();
  }
  await createHistory({recordType:'project',recordId:item.checklistId,recordItemId:item.id,event:'Checklist item changed',comment:`${item.documentName||item.documentTypeId}: ${updated.status}`});
  toast(`Checklist item is ${updated.status.toLowerCase().replace('_',' ')}.`);
  closeModal();
 }catch(error){toast(error.message||'Unable to update checklist item.',true)}
});
$('#page-content').addEventListener('click',e=>{
 const saveCompany=e.target.closest('[data-save-company-profile]');if(saveCompany){saveCompany.disabled=true;saveCompanyProfile().catch(error=>toast(error.message||'Unable to save the company profile.',true)).finally(()=>{if(saveCompany.isConnected)saveCompany.disabled=false});return}
 const manageTask=e.target.closest('[data-manage-documentation-task]');if(manageTask){const task=(db.documentationTasks||[]).find(item=>item.id===manageTask.dataset.manageDocumentationTask)||deriveDocumentationTasks({projects:visible(db.installations||[]),checklists:db.projectChecklists||[],checklistItems:db.checklistItems||[],portalApplications:db.portalApplications||[],subsidyClaims:db.subsidyClaims||[],existingTasks:db.documentationTasks||[]}).find(item=>item.id===manageTask.dataset.manageDocumentationTask);if(task)openDocumentationTask(task);return}
 const taskProject=e.target.closest('[data-open-task-project]');if(taskProject){const project=(db.installations||[]).find(item=>item.id===taskProject.dataset.openTaskProject);if(project)openProjectDocumentation(project);return}
 if(e.target.closest('[data-new-reminder-rule]')){openReminderRule();return}
 if(e.target.closest('[data-preview-documentation-reminders]')){
  const tasks=deriveDocumentationTasks({projects:visible(db.installations||[]),checklists:db.projectChecklists||[],checklistItems:db.checklistItems||[],portalApplications:db.portalApplications||[],subsidyClaims:db.subsidyClaims||[],existingTasks:db.documentationTasks||[]});
  window.__documentationReminderPreview=buildReminderOutbox({rules:db.reminderRules||[],tasks,existingOutbox:db.notificationOutbox||[],tenantId:tenantId()});
  toast(`${window.__documentationReminderPreview.length} in-app reminder preview${window.__documentationReminderPreview.length===1?'':'s'} ready; nothing was sent.`);
  render();return
 }
 if(e.target.closest('[data-export-documentation-tasks]')){
  const tasks=deriveDocumentationTasks({projects:visible(db.installations||[]),checklists:db.projectChecklists||[],checklistItems:db.checklistItems||[],portalApplications:db.portalApplications||[],subsidyClaims:db.subsidyClaims||[],existingTasks:db.documentationTasks||[]}).filter(task=>elevated()||task.ownerId===uid());
  const rows=tasks.map(task=>({projectId:task.projectId,sourceType:task.sourceType,taskKind:task.taskKind,title:task.title,owner:personOf(task.ownerId),dueAt:task.dueAt,status:task.status,priority:task.priority}));
  const csv=serializeDocumentationCsv(rows,[{key:'projectId',label:'Project'},{key:'sourceType',label:'Source'},{key:'taskKind',label:'Task kind'},{key:'title',label:'Action'},{key:'owner',label:'Owner'},{key:'dueAt',label:'Due date'},{key:'status',label:'Status'},{key:'priority',label:'Priority'}]);
  const url=URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'})),link=document.createElement('a');link.href=url;link.download=`MySolarDesk_Documentation_Tasks_${today()}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),500);return
 }
 const openSubsidy=e.target.closest('[data-open-subsidy-claim]');if(openSubsidy){const project=(db.installations||[]).find(item=>item.id===openSubsidy.dataset.openSubsidyClaim);if(project)openProjectSubsidy(project);return}
 const tablePage=e.target.closest('[data-table-page]');if(tablePage){tablePages[tablePage.dataset.tablePage]=Number(tablePage.dataset.pageNumber);render();return}
 const documentationTabButton=e.target.closest('[data-documentation-tab]');if(documentationTabButton){documentationTab=documentationTabButton.dataset.documentationTab;render();return}
 if(e.target.closest('[data-new-generation-template]')){openGenerationTemplate();return}
 const editGenerationTemplate=e.target.closest('[data-edit-generation-template]');if(editGenerationTemplate){openGenerationTemplate((db.documentTemplates||[]).find(item=>item.id===editGenerationTemplate.dataset.editGenerationTemplate));return}
 const cloneGenerationTemplate=e.target.closest('[data-clone-generation-template]');if(cloneGenerationTemplate){openGenerationTemplate((db.documentTemplates||[]).find(item=>item.id===cloneGenerationTemplate.dataset.cloneGenerationTemplate),true);return}
 const publishGenerationTemplate=e.target.closest('[data-publish-generation-template]');if(publishGenerationTemplate){const template=(db.documentTemplates||[]).find(item=>item.id===publishGenerationTemplate.dataset.publishGenerationTemplate),type=(db.documentationTypes||[]).find(item=>item.id===template?.documentTypeId);if(template){try{validateDocumentTemplate(template,type);writeRecord('documentTemplates',{...template,status:'PUBLISHED',publishedAt:stamp(),publishedBy:uid(),updatedAt:stamp(),updatedBy:uid()},template.id).then(()=>{toast('Generation template published.');refresh()}).catch(error=>toast(error.message,true))}catch(error){toast(error.message,true)}}return}
 if(e.target.closest('[data-new-document-type]')){openDocumentType();return}
 const editDocumentType=e.target.closest('[data-edit-document-type]');if(editDocumentType){openDocumentType((db.documentationTypes||[]).find(item=>item.id===editDocumentType.dataset.editDocumentType));return}
 const archiveDocumentType=e.target.closest('[data-archive-document-type]');if(archiveDocumentType&&confirm('Archive this document type? It will remain readable in history.')){const type=(db.documentationTypes||[]).find(item=>item.id===archiveDocumentType.dataset.archiveDocumentType);if(type)writeRecord('documentationTypes',{...type,active:false,updatedAt:stamp(),updatedBy:uid()},type.id).then(()=>{toast('Document type archived.');refresh().then(render)}).catch(error=>toast(error.message,true));return}
 if(e.target.closest('[data-new-workflow]')){openWorkflowTemplate();return}
 const editWorkflow=e.target.closest('[data-edit-workflow]');if(editWorkflow){openWorkflowTemplate((db.workflowTemplates||[]).find(item=>item.id===editWorkflow.dataset.editWorkflow));return}
 const addWorkflowRule=e.target.closest('[data-add-workflow-rule]');if(addWorkflowRule){const template=(db.workflowTemplates||[]).find(item=>item.id===addWorkflowRule.dataset.addWorkflowRule);if(template)openWorkflowRule(template);return}
 const cloneWorkflow=e.target.closest('[data-clone-workflow]');if(cloneWorkflow){openWorkflowTemplate((db.workflowTemplates||[]).find(item=>item.id===cloneWorkflow.dataset.cloneWorkflow),true);return}
 const archiveWorkflow=e.target.closest('[data-archive-workflow]');if(archiveWorkflow&&confirm('Archive this published workflow? Existing project snapshots are unchanged.')){const template=(db.workflowTemplates||[]).find(item=>item.id===archiveWorkflow.dataset.archiveWorkflow);if(template)writeRecord('workflowTemplates',{...template,lifecycle:'ARCHIVED',updatedAt:stamp(),updatedBy:uid()},template.id).then(()=>{toast('Workflow archived.');refresh().then(render)}).catch(error=>toast(error.message,true));return}
 const publishWorkflow=e.target.closest('[data-publish-workflow]');if(publishWorkflow){const template=(db.workflowTemplates||[]).find(item=>item.id===publishWorkflow.dataset.publishWorkflow);if(template){try{validateWorkflowTemplate({...template,lifecycle:'PUBLISHED'},db.workflowTemplates||[]);if(!template.effectiveFrom)throw Error('Set an effective-from date before publishing.');const rules=(db.workflowRules||[]).filter(rule=>rule.templateVersionId===template.id);if(!rules.length)throw Error('Add at least one workflow rule before publishing.');writeRecord('workflowTemplates',{...template,lifecycle:'PUBLISHED',publishedAt:stamp(),publishedBy:uid(),updatedAt:stamp(),updatedBy:uid()},template.id).then(()=>{toast('Workflow published. Existing project snapshots remain unchanged.');refresh().then(render)}).catch(error=>toast(error.message,true))}catch(error){toast(error.message,true)}}return}
 if(e.target.closest('[data-run-documentation-preview]')){window.__documentationPreviewState={state:$('[name="previewState"]')?.value||'Tamil Nadu',discomId:$('[name="previewDiscom"]')?.value||'',customerCategory:$('[name="previewCustomerCategory"]')?.value||'',systemType:$('[name="previewSystemType"]')?.value||'',schemeCode:$('[name="previewSchemeCode"]')?.value||'',capacityKw:num($('[name="previewCapacityKw"]')?.value)};render();return}
 const configTab=e.target.closest('[data-config-tab]');if(configTab){quotationConfigTab=configTab.dataset.configTab;render();return}
 if(e.target.closest('[data-start-quotation]')){openQuote();return}
 if(e.target.closest('[data-qwf-reset]')){if(quotationPreviewState?.dirty&&!confirm('Discard your changes and reset the quotation form?'))return;quotationPreviewState=null;render();return}
 if(e.target.closest('[data-qwf-calculate]')){
  try{quotationPreviewState.calculation=quotationPreviewPrice(quotationPreviewContext());quotationPreviewState.error=''}
  catch(error){quotationPreviewState.calculation=null;quotationPreviewState.error=error.message||'Unable to calculate this quotation.'}
  render();return
 }
 if(e.target.closest('[data-qwf-generate]')){
  try{quotationPreviewPrice(quotationPreviewContext());const dialog=$('#preview');if(dialog?.showModal)dialog.showModal();else toast('Quotation preview is not available in this browser.',true)}
  catch(error){quotationPreviewState.error=error.message||'Unable to preview this quotation.';quotationPreviewState.calculation=null;render()}
  return
 }
 if(e.target.closest('[data-qwf-close]')){$('#preview')?.close();return}
 const saveMaterial=e.target.closest('[data-qwf-save-quotation]');if(saveMaterial){saveMaterial.disabled=true;saveMaterialMasterQuotation().catch(error=>toast(error.message||'Unable to save the quotation.',true)).finally(()=>{if(saveMaterial.isConnected)saveMaterial.disabled=false});return}
 if(e.target.closest('[data-clear-bom-templates]')){clearBomTemplates().catch(error=>toast(error.message||'Unable to clear BOM templates.',true));return}
 const deleteBom=e.target.closest('[data-delete-bom-template]');if(deleteBom){const record=(db.bomTemplates||[]).find(item=>item.id===deleteBom.dataset.deleteBomTemplate);if(record&&confirm(`Delete BOM template "${record.name}"?`))removeBomTemplate(record).then(()=>{toast('BOM template deleted.');render()}).catch(error=>toast(error.message||'Unable to delete the BOM template.',true));return}
 const newConfig=e.target.closest('[data-new-quotation-config]');if(newConfig){openQuotationConfigRecord(newConfig.dataset.newQuotationConfig);return}
 const editConfig=e.target.closest('[data-edit-quotation-config]');if(editConfig){const record=db[editConfig.dataset.editQuotationConfig]?.find(item=>item.id===editConfig.dataset.id);if(record)openQuotationConfigRecord(editConfig.dataset.editQuotationConfig,record);else toast('Configuration record not found.',true);return}
 const cloneConfig=e.target.closest('[data-clone-quotation-config]');if(cloneConfig){const record=db[cloneConfig.dataset.cloneQuotationConfig]?.find(item=>item.id===cloneConfig.dataset.id);if(record)openQuotationConfigRecord(cloneConfig.dataset.cloneQuotationConfig,record,true);else toast('BOM template not found.',true);return}
 if(e.target.closest('[data-export-pricebook]')){downloadPriceBookCsv();return}
 if(e.target.closest('[data-export-solar-packages]')){downloadSolarPackagesCsv();return}
 if(e.target.closest('[data-pricebook-bulk]')){openPriceBookBulkUpdate();return}
 const importPage=e.target.closest('[data-import-page]');if(importPage){saveVisibleLeadImportEdits();leadImportPage=Number(importPage.dataset.importPage);render();return}
 if(e.target.closest('[data-import-cancel]')){if(busy)return;leadImportRows=null;leadImportReady=false;leadImportProgress=null;render();return}
 if(e.target.closest('[data-import-update]')){updateLeadImportPreview();return}
 if(e.target.closest('[data-import-confirm]')){importReviewedLeads();return}
 if(e.target.closest('[data-dashboard-export]')){csvExport();return}
 if(e.target.closest('[data-report-export]')){exportReport();return}
 if(e.target.closest('[data-finance-export]')){exportFinanceReport();return}
 if(e.target.closest('[data-finance-print]')){
  const report=$('#page-content').cloneNode(true);
  report.querySelectorAll('.head-actions').forEach(actions=>actions.remove());
  const content=`<div class="finance-report-print"><header class="finance-report-heading"><div class="eyebrow">${esc($('#page-eyebrow').textContent)}</div><h1>${esc($('#page-title').textContent)}</h1><p>${esc($('#page-subtitle').textContent)}</p></header><div class="finance-report-content">${report.innerHTML}</div></div>`;
  openPrintWindow('Finance report',content);
  window.print();return
 }
 if(e.target.closest('[data-invoice-settings]')){invoiceSettingsForm();return}
 if(e.target.closest('[data-credit-note]')){openCreditNote();return}
 const milestonePayment=e.target.closest('[data-milestone-payment]');if(milestonePayment){const milestone=db.paymentMilestones.find(item=>item.id===milestonePayment.dataset.milestonePayment);if(milestone){const paid=db.payments.filter(payment=>payment.milestoneId===milestone.id&&['Verified','Received','Disbursed'].includes(normalizePaymentStatus(payment.status))).reduce((sum,payment)=>sum+num(payment.totalAmount??payment.amount),0);openPayment({leadId:milestone.leadId,kind:milestone.name,amount:Math.max(0,num(milestone.amount)-paid),milestoneId:milestone.id,status:'Promised'})}return}
 const financeAction=e.target.closest('[data-finance-action]');if(financeAction){const id=financeAction.dataset.id,action=financeAction.dataset.financeAction;try{if(action==='print-invoice')printInvoiceDocument(id);else if(action==='print-receipt')printPaymentReceipt(id);else if(action==='edit-invoice')openInvoice(db.invoices.find(invoice=>invoice.id===id));else if(action==='issue-invoice')issueInvoice(id).catch(error=>toast(error.message||'Unable to issue invoice.',true));else if(action==='cancel-invoice')cancelInvoice(id).then(refresh).catch(error=>toast(error.message||'Unable to cancel invoice.',true));else if(action==='credit-note')openCreditNote(id);else if(action==='remind')remindInvoice(id,'Email').catch(error=>toast(error.message||'Unable to open reminder.',true));else if(action==='remind-whatsapp')remindInvoice(id,'WhatsApp').catch(error=>toast(error.message||'Unable to open reminder.',true));else if(action==='share-email')shareInvoice(id,'Email');else if(action==='share-whatsapp')shareInvoice(id,'WhatsApp')}catch(error){toast(error.message||'Unable to complete invoice action.',true)}return}
 if(e.target.closest('[data-save-plan]')){saveWorkspacePlan();return}
 const demoPlan=e.target.closest('[data-demo-plan]');if(demoPlan){chooseDemoPlan(demoPlan.dataset.demoPlan);return}
 const createCompany=e.target.closest('[data-create-company]');if(createCompany){createCompanyWorkspace();return}
 const updateCompany=e.target.closest('[data-update-company-plan]');if(updateCompany){updateCompanyPlan(updateCompany.dataset.updateCompanyPlan);return}
 const toggleCompany=e.target.closest('[data-toggle-company-status]');if(toggleCompany){toggleCompanyStatus(toggleCompany.dataset.toggleCompanyStatus);return}
 if(e.target.closest('[data-new-solar-kit]')){openSolarKit();return}
 const solarKitEdit=e.target.closest('[data-edit-solar-kit]');if(solarKitEdit){const kit=db.solarKits.find(item=>item.id===solarKitEdit.dataset.editSolarKit);if(kit)openSolarKit(kit);return}
 if(e.target.closest('[data-new-catalog]')){openCatalogItem();return}
 const catalogEdit=e.target.closest('[data-edit-catalog]');if(catalogEdit){const item=db.catalog.find(row=>row.id===catalogEdit.dataset.editCatalog);if(item)openCatalogItem(item);return}
 if(e.target.closest('[data-dashboard-new-lead]')){openLead();return}
 const quotePrint=e.target.closest('[data-print-quote]');if(quotePrint){printQuote(quotePrint.dataset.printQuote);return}
 const quoteStatus=e.target.closest('[data-quotation-status]');if(quoteStatus){const quote=db.quotations.find(item=>item.id===quoteStatus.dataset.quotationStatus);if(quote)openQuotationStatus(quote);else toast('Quotation not found.',true);return}
 const quoteRevision=e.target.closest('[data-quotation-revision]');if(quoteRevision){const quote=db.quotations.find(item=>item.id===quoteRevision.dataset.quotationRevision);if(quote)openQuotationGenerator(quote,true);else toast('Quotation not found.',true);return}
 const invoicePrint=e.target.closest('[data-print-invoice]');if(invoicePrint){printInvoice(invoicePrint.dataset.printInvoice);return}
 const stockItem=e.target.closest('[data-stock-item]');if(stockItem){const item=db.inventory.find(row=>row.id===stockItem.dataset.stockItem);if(item)openStockMovement(item);return}
 const page=e.target.closest('[data-page-go]');if(page){goPage(page.dataset.pageGo);return}
 const action=e.target.closest('[data-act]');if(!action)return;
 const id=action.dataset.id,type=action.dataset.act;
  if(type==='documentation-installation'){const project=db.installations.find(item=>item.id===id);if(project)openProjectDocumentation(project);return}
 if(type==='new-amc'){openFeatureRecord('amc');return}
 if(type==='new-serviceTicket'){openFeatureRecord('serviceTicket');return}
 const col=type.replace('edit-',''),mapping={lead:['leads',openLead],followup:['followups',openFollowup],quotation:['quotations',record=>openQuotationGenerator(record,normalizeQuotationStatus(record.status)!=='Draft')],installation:['installations',openInstallation],payment:['payments',record=>openPayment({...record,totalAmount:nextPaymentAmountForEdit(record)})],team:['users',openTeam],survey:['surveys',openFeatureRecord],subsidy:['subsidies',openFeatureRecord],loan:['loans',openFeatureRecord],inventory:['inventory',openFeatureRecord],amc:['amcs',openFeatureRecord],serviceTicket:['serviceTickets',openFeatureRecord]};
 const entry=mapping[col];if(!entry)return;
 const record=db[entry[0]]?.find(item=>item.id===id);if(!record){toast('Record not found',true);return}
 if(['survey','subsidy','loan','inventory','amc','serviceTicket'].includes(col))entry[1](col,record);else entry[1](record)
});
$('#page-content').addEventListener('input',e=>{
 if(currentPage==='quotationPreview'&&quotationPreviewState){
  const field=e.target.closest('[data-qwf-field]');
  if(field){
   const name=field.dataset.qwfField;
   quotationPreviewState[name]=field.type==='checkbox'?field.checked:field.value;
   quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';
   const status=$('#status'),generate=$('[data-qwf-generate]'),foot=$('#footstatus');
   if(status)status.textContent='Inputs changed · calculate price again before generating.';
   if(generate)generate.disabled=true;
   if(foot)foot.textContent='Draft · Price not calculated';
   return
  }
  const quantity=e.target.closest('[data-qwf-quantity]');
  if(quantity){
   quotationPreviewState.quantities[quantity.dataset.qwfQuantity]=quantity.value;
   quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';
   const status=$('#status'),generate=$('[data-qwf-generate]'),foot=$('#footstatus');
   if(status)status.textContent='Inputs changed · calculate price again before generating.';
   if(generate)generate.disabled=true;
   if(foot)foot.textContent='Draft · Price not calculated';
   return
  }
  const charge=e.target.closest('[data-qwf-charge]');
  if(charge){
   quotationPreviewState.chargeAmounts[charge.dataset.qwfCharge]=charge.value;
   quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';
   const status=$('#status'),generate=$('[data-qwf-generate]'),foot=$('#footstatus');
   if(status)status.textContent='Inputs changed · calculate price again before generating.';
   if(generate)generate.disabled=true;
   if(foot)foot.textContent='Draft · Price not calculated';
   return
  }
 }
 if(!e.target.matches('[data-import-field]'))return;leadImportReady=false;const button=$('#page-content [data-import-confirm]');if(button)button.disabled=true;const status=$('#page-content .import-status');if(status)status.textContent='Changes not updated yet. Click Update preview before importing.'
});
$('#page-content').addEventListener('change',event=>{
 if(currentPage!=='quotationPreview')return;
 const field=event.target.closest('[data-qwf-field]');
 if(field){
  const name=field.dataset.qwfField,value=field.type==='checkbox'?field.checked:field.value;
  if(name==='customer'){quotationPreviewState.leadId=value;const selectedLead=leadOf(value);quotationPreviewState.customerName=selectedLead?.customerName||'';quotationPreviewState.customerPhone=selectedLead?.phone||''}
  else if(name==='type'){
   quotationPreviewState.systemType=value;
   const nextSystem=activeQuotationConfigurations('systemConfigurations').find(item=>item.systemType===value&&supportedQuotationCapacity(item));
   quotationPreviewState.systemConfigurationId=nextSystem?.id||'';
   quotationPreviewState.capacityChoiceId=quotationCapacityChoiceId(nextSystem?.nominalCapacityKw,nextSystem?.phase);
   quotationPreviewState.capacityKw=num(nextSystem?.nominalCapacityKw);quotationPreviewState.phase=nextSystem?.phase||'';
   quotationPreviewState.panelClassification=nextSystem?.panelClassification||'NDCR';
   quotationPreviewState.structureConfigurationId=activeQuotationConfigurations('structureConfigurations').find(item=>item.id==='STRUCTURE-STANDARD')?.id||activeQuotationConfigurations('structureConfigurations')[0]?.id||'';
  }else if(name==='capacity'){
   const selectedCapacity=quotationCapacityOptions(quotationPreviewState.systemType).find(item=>item.id===value);
   const selectedSystem=selectedCapacity?configuredSystemForCapacity(activeQuotationConfigurations('systemConfigurations'),quotationPreviewState.systemType,selectedCapacity.nominalCapacityKw,selectedCapacity.phase,quotationPreviewState.panelClassification):null;
   quotationPreviewState.capacityChoiceId=value;quotationPreviewState.capacityKw=selectedCapacity?.nominalCapacityKw||0;quotationPreviewState.phase=selectedCapacity?.phase||'';
   quotationPreviewState.systemConfigurationId=selectedSystem?.id||'';
   if(selectedSystem)quotationPreviewState.panelClassification=selectedSystem.panelClassification||quotationPreviewState.panelClassification;
  }else if(name==='panelClassification'){
   quotationPreviewState.panelClassification=value;
   const selectedCapacity=quotationCapacityOptions(quotationPreviewState.systemType).find(item=>item.id===quotationPreviewState.capacityChoiceId);
   const selectedSystem=selectedCapacity?configuredSystemForCapacity(activeQuotationConfigurations('systemConfigurations'),quotationPreviewState.systemType,selectedCapacity.nominalCapacityKw,selectedCapacity.phase,value):null;
   quotationPreviewState.systemConfigurationId=selectedSystem?.id||'';
  }
  else quotationPreviewState[name]=value;
  quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';
  if(['type','capacity','panelClassification','bomTemplateId'].includes(name)){quotationPreviewState.quantities={};quotationPreviewState.materialIds={};quotationPreviewState.omittedRowIds=[];quotationPreviewState.optionalTouchedIds=[]}
  render();
  return;
 }
 const quantity=event.target.closest('[data-qwf-quantity]');
 if(quantity){quotationPreviewState.quantities[quantity.dataset.qwfQuantity]=quantity.value;quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';return}
 const charge=event.target.closest('[data-qwf-charge]');
 if(charge){quotationPreviewState.chargeAmounts[charge.dataset.qwfCharge]=charge.value;quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';return}
 const material=event.target.closest('[data-qwf-material]');
 if(material){quotationPreviewState.materialIds[material.dataset.qwfMaterial]=material.value;quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';return}
 const optional=event.target.closest('[data-qwf-optional]');
 if(optional){
  const id=optional.dataset.qwfOptional;
  quotationPreviewState.optionalTouchedIds=[...new Set([...quotationPreviewState.optionalTouchedIds,id])];
  if(optional.checked)quotationPreviewState.omittedRowIds=quotationPreviewState.omittedRowIds.filter(item=>item!==id);
  else quotationPreviewState.omittedRowIds=[...new Set([...quotationPreviewState.omittedRowIds,id])];
  quotationPreviewState.dirty=true;quotationPreviewState.calculation=null;quotationPreviewState.error='';render()
 }
});
$('#lead-template-btn').addEventListener('click',downloadLeadTemplate);$('#lead-import-btn').addEventListener('click',()=>{if(busy)return;if(leadImportProgress?.leadSaved||leadImportProgress?.historySaved){toast('Resume the partial import before starting another import.',true);return}if(leadImportRows&&!confirm('Discard the current lead review and choose another file?'))return;$('#lead-import-file').click()});$('#lead-import-file').addEventListener('change',e=>{const file=e.target.files[0];e.target.value='';if(file)readLeadImportFile(file)});
$('#main-action').addEventListener('click',mainAction);$('#export-btn').addEventListener('click',csvExport);$('#refresh').addEventListener('click',async()=>{try{await refresh();toast('Workspace refreshed')}catch(e){loginError(e)}});$('#super-admin-workspace').addEventListener('change',async event=>selectSuperAdminWorkspace(event.target.value));
$('#mobile-menu').addEventListener('click',()=>{$('#sidebar').classList.add('open');$('#mobile-overlay').classList.remove('hidden')});$('#mobile-overlay').onclick=()=>{$('#sidebar').classList.remove('open');$('#mobile-overlay').classList.add('hidden')};
$('#logout').onclick=async()=>{if(isDemo){const others=db.users.filter(u=>u.active);const next=others[(others.findIndex(u=>u.id===uid())+1)%others.length];currentUser=next;try{localStorage.setItem(demoUserStorageKey,next.id)}catch{};toast('Demo role changed: '+next.name);goPage('dashboard');showApp()}else await fb.authApi.signOut(fb.auth)};
$('#demo-reset').onclick=()=>{if(!confirm('Reset demo data and discard your test changes?'))return;db=seed();currentUser=normalizeUser(db.users[0]);try{localStorage.removeItem(demoUserStorageKey)}catch{};applyDemoPlan(db.workspace.plan);saveDemo();showApp();toast('Demo data restored')};
window.addEventListener('keydown',e=>{if(e.key==='Escape'){closeModal();closeGlobalSearch()}});
$('#page-content').addEventListener('click',event=>{if(event.target.closest('[data-remove-quotation-logo]'))saveQuotationLogo('').catch(error=>toast(error.message||'Unable to remove the quotation logo.',true))});
$('#page-content').addEventListener('change',async event=>{const packageInput=event.target.closest('[data-import-solar-packages]');if(packageInput){const file=packageInput.files?.[0];packageInput.value='';try{await importSolarPackagesCsv(file)}catch(error){toast(error.message||'Unable to import solar packages.',true)}return}const priceBookInput=event.target.closest('[data-import-pricebook]');if(priceBookInput){const file=priceBookInput.files?.[0];priceBookInput.value='';try{await importPriceBookCsv(file)}catch(error){toast(error.message||'Unable to import customer prices.',true)}return}const input=event.target.closest('[data-quotation-logo-file]');if(!input)return;const file=input.files?.[0];input.value='';try{await uploadQuotationLogo(file)}catch(error){toast(error.message||'Unable to save the quotation logo.',true)}});
$('#page-content').addEventListener('click',async event=>{
 const assign=event.target.closest('[data-technical-assign]');
 if(assign){const project=technicalProject(assign.dataset.technicalAssign);if(project)openTechnicalAssignment(project);return}
 const open=event.target.closest('[data-technical-open]');
 if(open){
  const project=technicalProject(open.dataset.technicalOpen);
  if(!project||!technicalUserCanEdit(project)){toast('You do not have access to this project.',true);return}
  technicalProjectId=project.id;technicalStep=0;technicalDraft=createTechnicalInstallation(project,(db.technicalInstallations||[]).find(item=>item.projectId===project.id),{tenantId:tenantId(),actorId:uid()});goPage('technicalInstallation');return
 }
 if(event.target.closest('[data-technical-back]')){technicalProjectId='';technicalDraft=null;stopTechnicalCamera();goPage('installations');return}
 const stepButton=event.target.closest('[data-technical-step]');if(stepButton){technicalStep=Number(stepButton.dataset.technicalStep);stopTechnicalCamera();render();return}
 if(event.target.closest('[data-technical-camera-start]')){await startTechnicalCamera();return}
 if(event.target.closest('[data-technical-camera-stop]')){stopTechnicalCamera();return}
 if(event.target.closest('[data-technical-add-panel]')){try{await addTechnicalPanel()}catch(error){toast(error.message||'Unable to register this module.',true)}return}
 const removePanel=event.target.closest('[data-technical-remove-panel]');if(removePanel){if(technicalRecordLocked())return;technicalDraft.panelSerials.splice(Number(removePanel.dataset.technicalRemovePanel),1);technicalDraft.completedSteps=technicalDraft.completedSteps.filter(index=>index!==1);render();return}
 if(event.target.closest('[data-technical-save]')){
  const saveButton=event.target.closest('[data-technical-save]');saveButton.disabled=true;
  try{await saveTechnicalRecord();toast('Installation draft saved.');render()}catch(error){toast(error.message||'Unable to save the installation draft.',true)}finally{if(saveButton.isConnected)saveButton.disabled=false}return
 }
 if(event.target.closest('[data-technical-next]')){technicalAdvance();return}
 if(event.target.closest('[data-technical-back-step]')){if(technicalStep>0){technicalStep--;stopTechnicalCamera();render()}return}
 if(event.target.closest('[data-technical-submit]')){await submitTechnicalRecord();return}
 if(event.target.closest('[data-technical-review]')){openTechnicalReview();return}
 if(event.target.closest('[data-technical-clear-signature]')){
  if(technicalRecordLocked())return;
  const canvas=$('#technical-signature');if(canvas)canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  technicalDraft.signatureData='';technicalDraft.completedSteps=technicalDraft.completedSteps.filter(index=>index!==6);render();return
 }
});
$('#page-content').addEventListener('input',event=>{
 const control=event.target.closest('[data-technical-field]');
 if(control&&control.type!=='checkbox')setTechnicalField(control)
});
$('#page-content').addEventListener('change',async event=>{
 const control=event.target.closest('[data-technical-field]');
 if(control){setTechnicalField(control);return}
 const photoInput=event.target.closest('[data-technical-photo]');
 if(!photoInput)return;
 if(technicalRecordLocked()){toast('Submitted installation records are read-only.',true);return}
 const file=photoInput.files?.[0],index=Number(photoInput.dataset.technicalPhoto);photoInput.value='';
 if(!file)return;
 try{
  const blob=await technicalPhotoBlob(file),asset=await uploadTechnicalAsset(blob,`photo-${index+1}`);
  technicalDraft.photos[index]={...asset,category:TECHNICAL_PHOTOS[index],mimeType:'image/jpeg'};
  technicalDraft.completedSteps=technicalDraft.completedSteps.filter(step=>step!==5);
  if(technicalDraft.status==='CHANGES_REQUESTED')technicalDraft.status='DRAFT';
  await saveTechnicalRecord();render();toast('Installation photo attached securely.')
 }catch(error){toast(error.message||'Unable to attach the installation photo.',true)}
});
const config=window.SOLARCRM_FIREBASE_CONFIG||{};
function openLogin(){
 $('#public-site').classList.add('hidden');$('#login').classList.remove('hidden');$('#login-error').textContent='';
 if(!(config.apiKey&&config.authDomain&&config.projectId&&config.appId)){$('#login-form').classList.add('hidden');$('#google-login').classList.add('hidden');$('#login-error').textContent='Team sign-in is not configured yet. You can still explore the sample demo below.';return}
 $('#login-form').classList.remove('hidden');
 if(firebaseReady)return;
 const submit=$('#login-form button[type="submit"]');submit.disabled=true;$('#login-error').textContent='Connecting to secure sign-in…';
 if(!firebaseInitPromise)firebaseInitPromise=initFirebase().then(()=>{firebaseReady=true}).catch(error=>{firebaseInitPromise=null;throw error});
 firebaseInitPromise.then(()=>{submit.disabled=false;$('#login-error').textContent=''}).catch(error=>{console.error(error);$('#login-error').textContent='Cannot connect to Firebase. Verify config.js and Internet access.';submit.disabled=true})
}
document.querySelectorAll('[data-login-open]').forEach(button=>button.addEventListener('click',openLogin));
$('#login-home').addEventListener('click',()=>{$('#login').classList.add('hidden');$('#public-site').classList.remove('hidden')});
updatePublicPricing();
updateSalesLinks();
const customerUploadToken=new URLSearchParams(window.location.search).get('customerUpload');
if(customerUploadToken){
  $('#public-site').classList.add('hidden');$('#login').classList.add('hidden');$('#app').classList.add('hidden');
  if(requestedDemo){demoInit();renderCustomerUploadPage(customerUploadToken)}else{
    document.body.innerHTML='<main style="max-width:560px;margin:10vh auto;padding:24px;font-family:system-ui"><h1>Upload unavailable</h1><p>Live public uploads require a trusted backend. Contact the installation company for assistance.</p></main>';
  }
}else if(requestedDemo){$('#demo-banner span').textContent='Sample data only. Changes are saved in this browser. Reset anytime to restore the original demo.';demoInit();const selectedPlan=requestedDemoPlan||normalizePlanId(db.workspace?.plan);applyDemoPlan(selectedPlan);showApp();if(requestedDemoPlan){const url=new URL(window.location.href);url.searchParams.delete('plan');window.history.replaceState({},'',url)}}else $('#public-site').classList.remove('hidden');
})();
