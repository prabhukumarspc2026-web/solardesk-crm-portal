import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from '@firebase/rules-unit-testing';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';

let testEnv;

before(async () => {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
  assert.ok(emulatorHost, 'Run these tests with the Firestore emulator.');
  const [host, port] = emulatorHost.split(':');
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-solardesk-rules',
    firestore: {
      host,
      port: Number(port),
      rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
    }
  });

  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await Promise.all([
      setDoc(doc(db, 'workspaces/tenant-a'), {
        name: 'Company A', plan: 'starter', active: true, activeUserCount: 6,
        activeRoleCounts: {
          business_owner: 2, sales_manager: 1, sales_executive: 1,
          project_manager: 1, project_executive: 1
        }
      }),
      setDoc(doc(db, 'workspaces/tenant-b'), {
        name: 'Company B', plan: 'scale', active: true, activeUserCount: 1,
        activeRoleCounts: {
          business_owner: 1, sales_manager: 0, sales_executive: 0,
          project_manager: 0, project_executive: 0
        }
      }),
      setDoc(doc(db, 'tenantDirectory/tenant-a'), {
        name: 'Company A', plan: 'starter', active: true, activeUserCount: 6,
        activeRoleCounts: {
          business_owner: 2, sales_manager: 1, sales_executive: 1,
          project_manager: 1, project_executive: 1
        }
      }),
      setDoc(doc(db, 'tenantDirectory/tenant-b'), {
        name: 'Company B', plan: 'scale', active: true, activeUserCount: 1,
        activeRoleCounts: {
          business_owner: 1, sales_manager: 0, sales_executive: 0,
          project_manager: 0, project_executive: 0
        }
      }),
      setDoc(doc(db, 'workspaces/tenant-c'), {
        name: 'Company C', plan: 'free', active: true, activeUserCount: 1,
        activeRoleCounts: {
          business_owner: 1, sales_manager: 0, sales_executive: 0,
          project_manager: 0, project_executive: 0
        }
      }),
      setDoc(doc(db, 'tenantDirectory/tenant-c'), {
        name: 'Company C', plan: 'free', active: true, activeUserCount: 1,
        activeRoleCounts: {
          business_owner: 1, sales_manager: 0, sales_executive: 0,
          project_manager: 0, project_executive: 0
        }
      }),
      setDoc(doc(db, 'users/owner-a'), {
        name: 'Owner A', email: 'owner-a@example.com', role: 'business_owner',
        active: true, tenantId: 'tenant-a'
      }),
      setDoc(doc(db, 'users/legacy-owner'), {
        name: 'Legacy Owner', email: 'legacy-owner@example.com', role: 'admin',
        active: true, tenantId: 'tenant-a'
      }),
      setDoc(doc(db, 'users/super-admin-a'), {
        name: 'Super Admin', email: 'super-admin@example.com', role: 'super_admin',
        active: true
      }),
      setDoc(doc(db, 'users/owner-b'), {
        name: 'Owner B', email: 'owner-b@example.com', role: 'business_owner',
        active: true, tenantId: 'tenant-b'
      }),
      setDoc(doc(db, 'users/owner-c'), {
        name: 'Owner C', email: 'owner-c@example.com', role: 'business_owner',
        active: true, tenantId: 'tenant-c'
      }),
      setDoc(doc(db, 'users/sales-manager-a'), {
        name: 'Sales Manager', email: 'sales-manager@example.com', role: 'sales_manager',
        active: true, tenantId: 'tenant-a'
      }),
      setDoc(doc(db, 'users/sales-executive-a'), {
        name: 'Sales Executive', email: 'sales-executive@example.com', role: 'sales_executive',
        active: true, tenantId: 'tenant-a'
      }),
      setDoc(doc(db, 'users/project-manager-a'), {
        name: 'Project Manager', email: 'project-manager@example.com', role: 'project_manager',
        active: true, tenantId: 'tenant-a'
      }),
      setDoc(doc(db, 'users/project-executive-a'), {
        name: 'Project Executive', email: 'project-executive@example.com', role: 'project_executive',
        active: true, tenantId: 'tenant-a'
      }),
      setDoc(doc(db, 'leads/lead-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a', createdBy: 'owner-a'
      }),
      setDoc(doc(db, 'leads/lead-super-admin-assigned'), {
        tenantId: 'tenant-a', assignedTo: 'super-admin-a', createdBy: 'owner-a'
      }),
      setDoc(doc(db, 'leads/lead-sales-executive'), {
        tenantId: 'tenant-a', assignedTo: 'sales-executive-a', createdBy: 'sales-executive-a'
      }),
      setDoc(doc(db, 'leads/lead-project-executive'), {
        tenantId: 'tenant-a', assignedTo: 'project-executive-a', createdBy: 'project-executive-a'
      }),
      setDoc(doc(db, 'leads/lead-b'), {
        tenantId: 'tenant-b', assignedTo: 'owner-b', createdBy: 'owner-b'
      }),
      setDoc(doc(db, 'payments/payment-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'followups/followup-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'quotations/quotation-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'installations/installation-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'installations/installation-technician-a'), {
        tenantId: 'tenant-a', assignedTo: 'project-executive-a'
      }),
      setDoc(doc(db, 'surveys/survey-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'subsidies/subsidy-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'loans/loan-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'inventory/item-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'catalog/catalog-a'), {
        tenantId: 'tenant-a', name: 'Solar panel'
      }),
      setDoc(doc(db, 'solarKits/solar-kit-a'), {
        tenantId: 'tenant-a', name: 'Tenant A Hybrid kit', shared: true
      }),
      setDoc(doc(db, 'solarKits/solar-kit-b'), {
        tenantId: 'tenant-b', name: 'Tenant B Hybrid kit', shared: true
      }),
      setDoc(doc(db, 'solarPackages/package-a'), {
        tenantId: 'tenant-a', name: 'Tenant A standard package', status: 'Active',
        assignedTo: 'owner-a', createdBy: 'owner-a'
      }),
      setDoc(doc(db, 'stockMovements/movement-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'amcs/amc-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'serviceTickets/ticket-a'), {
        tenantId: 'tenant-a', assignedTo: 'owner-a'
      }),
      setDoc(doc(db, 'history/history-a'), {
        tenantId: 'tenant-a', feature: 'leads', recordType: 'sales',
        assignedTo: 'owner-a'
      })
    ]);
  });
});

after(async () => {
  await testEnv?.cleanup();
});

test('enforces tenant boundaries, plan features, and seat caps', async () => {
  const db = testEnv.authenticatedContext('owner-a').firestore();
  const superAdminDb = testEnv.authenticatedContext('super-admin-a').firestore();

  await assertSucceeds(getDocs(collection(superAdminDb, 'workspaces')));
  await assertSucceeds(getDocs(collection(superAdminDb, 'tenantDirectory')));
  const companyMetadata = await getDoc(doc(superAdminDb, 'tenantDirectory/tenant-b'));
  assert.deepEqual(Object.keys(companyMetadata.data()).sort(),
    ['active', 'activeRoleCounts', 'activeUserCount', 'name', 'plan'].sort());
  await assertSucceeds(getDoc(doc(superAdminDb, 'workspaces/tenant-b')));
  await assertFails(getDoc(doc(db, 'tenantDirectory/tenant-b')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'users/owner-a')));
  await assertSucceeds(getDocs(collection(superAdminDb, 'users')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'leads/lead-a')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'leads/lead-super-admin-assigned')));
  for (const path of [
    'followups/followup-a', 'quotations/quotation-a',
    'installations/installation-a', 'surveys/survey-a',
    'subsidies/subsidy-a', 'history/history-a',
    'amcs/amc-a', 'serviceTickets/ticket-a'
  ]) {
    await assertSucceeds(getDoc(doc(superAdminDb, path)));
  }
  await assertSucceeds(getDocs(query(
    collection(superAdminDb, 'leads'),
    where('tenantId', '==', 'tenant-a')
  )));
  await assertSucceeds(getDocs(collection(superAdminDb, 'leads')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'payments/payment-a')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'loans/loan-a')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'inventory/item-a')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'catalog/catalog-a')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'stockMovements/movement-a')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'workspaces/tenant-a/internal/seatChange')));
  await updateDoc(doc(superAdminDb, 'leads/lead-a'), { notes: 'Updated by global administrator' });
  assert.equal((await getDoc(doc(superAdminDb, 'leads/lead-a'))).data().notes,
    'Updated by global administrator');
  await setDoc(doc(superAdminDb, 'leads/lead-admin-created'), {
    tenantId: 'tenant-b', assignedTo: 'owner-b', createdBy: 'super-admin-a'
  });

  await assertFails(setDoc(doc(superAdminDb, 'leads/lead-invalid-tenant'), {
    tenantId: 'tenant-missing', assignedTo: 'super-admin-a'
  }));
  await assertFails(updateDoc(doc(superAdminDb, 'users/owner-b'), { role: 'sales_manager' }));

  await assertSucceeds(getDoc(doc(db, 'leads/lead-a')));
  const legacyOwnerDb = testEnv.authenticatedContext('legacy-owner').firestore();
  await assertSucceeds(getDoc(doc(legacyOwnerDb, 'leads/lead-a')));
  await assertFails(getDoc(doc(db, 'leads/lead-b')));
  await assertFails(getDoc(doc(db, 'workspaces/tenant-b')));
  await assertSucceeds(getDocs(query(
    collection(db, 'leads'),
    where('tenantId', '==', 'tenant-a')
  )));
  await assertFails(getDocs(collection(db, 'leads')));
  await assertSucceeds(getDoc(doc(db, 'catalog/catalog-a')));
  await assertFails(getDoc(doc(db, 'payments/payment-a')));
  await assertFails(getDoc(doc(db, 'inventory/item-a')));

  await assertFails(updateDoc(doc(db, 'workspaces/tenant-a'), {
    plan: 'business',
    updatedAt: new Date().toISOString()
  }));
  await assertFails(updateDoc(doc(db, 'users/owner-a'), { role: 'super_admin' }));
  const updateCompanyMetadata = async (workspaceId, updates) => {
    const updatedAt = new Date().toISOString();
    const batch = writeBatch(superAdminDb);
    batch.update(doc(superAdminDb, `workspaces/${workspaceId}`), { ...updates, updatedAt });
    batch.update(doc(superAdminDb, `tenantDirectory/${workspaceId}`), { ...updates, updatedAt });
    await batch.commit();
  };
  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'business' }));
  await assertSucceeds(updateCompanyMetadata('tenant-a', { active: false }));
  await assertSucceeds(updateCompanyMetadata('tenant-a', { active: true }));
  await assertFails(setDoc(doc(superAdminDb, 'users/another-super-admin'), {
    name: 'Not allowed',
    email: 'not-allowed@example.com',
    role: 'super_admin',
    active: true
  }));

  const workspaceBatch = writeBatch(superAdminDb);
  const newWorkspaceMetadata = {
    name: 'New Company', plan: 'free', active: true, activeUserCount: 1,
    activeRoleCounts: {
      business_owner: 1, sales_manager: 0, sales_executive: 0,
      project_manager: 0, project_executive: 0
    },
    updatedAt: new Date().toISOString()
  };
  workspaceBatch.set(doc(superAdminDb, 'workspaces/tenant-new'), {
    ...newWorkspaceMetadata
  });
  workspaceBatch.set(doc(superAdminDb, 'tenantDirectory/tenant-new'), {
    ...newWorkspaceMetadata
  });
  workspaceBatch.set(doc(superAdminDb, 'users/new-company-owner'), {
    name: 'New Owner', email: 'new-owner@example.com', role: 'business_owner',
    active: true, tenantId: 'tenant-new'
  });
  await assertSucceeds(workspaceBatch.commit());
  await assertSucceeds(getDoc(doc(superAdminDb, 'tenantDirectory/tenant-new')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'workspaces/tenant-new')));
  await assertSucceeds(getDoc(doc(superAdminDb, 'users/new-company-owner')));

  await assertSucceeds(getDoc(doc(db, 'payments/payment-a')));
  await assertSucceeds(getDoc(doc(db, 'loans/loan-a')));
  await assertFails(getDoc(doc(db, 'inventory/item-a')));

  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'scale' }));
  await assertSucceeds(getDoc(doc(db, 'inventory/item-a')));
  await assertSucceeds(getDoc(doc(db, 'stockMovements/movement-a')));

  const addActiveSalesUser = userId => runTransaction(db, async transaction => {
    const userRef = doc(db, `users/${userId}`);
    const workspaceRef = doc(db, 'workspaces/tenant-a');
    const [user, workspace] = await Promise.all([
      transaction.get(userRef),
      transaction.get(workspaceRef)
    ]);
    assert.equal(user.exists(), false);
    const activeUserCount = workspace.data().activeUserCount + 1;
    const activeRoleCounts = {
      ...workspace.data().activeRoleCounts,
      sales_executive: workspace.data().activeRoleCounts.sales_executive + 1
    };
    transaction.update(workspaceRef, {
      activeUserCount,
      activeRoleCounts,
      updatedAt: new Date().toISOString()
    });
    transaction.update(doc(db, 'tenantDirectory/tenant-a'), {
      activeUserCount,
      activeRoleCounts,
      updatedAt: new Date().toISOString()
    });
    transaction.set(doc(db, 'workspaces/tenant-a/internal/seatChange'), {
      userId, action: 'activate', updatedAt: new Date().toISOString()
    });
    transaction.set(userRef, {
      name: userId,
      email: `${userId}@example.com`,
      role: 'sales_executive',
      active: true,
      tenantId: 'tenant-a'
    });
  });

  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'free' }));
  await assertFails(addActiveSalesUser('free-over-limit'));
  await assertFails(setDoc(doc(superAdminDb, 'users/super-admin-free-over-limit'), {
    name: 'Over limit', email: 'super-admin-over-limit@example.com',
    role: 'sales_executive', active: true, tenantId: 'tenant-a'
  }));
  await assertFails(runTransaction(superAdminDb, async transaction => {
    const workspaceRef = doc(superAdminDb, 'workspaces/tenant-a');
    const [workspace] = await Promise.all([transaction.get(workspaceRef)]);
    const activeUserCount = workspace.data().activeUserCount + 1;
    const updatedAt = new Date().toISOString();
    transaction.update(workspaceRef, { activeUserCount, updatedAt });
    transaction.update(doc(superAdminDb, 'tenantDirectory/tenant-a'), {
      activeUserCount, updatedAt
    });
    transaction.set(doc(superAdminDb, 'workspaces/tenant-a/internal/seatChange'), {
      userId: 'super-admin-transaction-over-limit', action: 'activate', updatedAt
    });
    transaction.set(doc(superAdminDb, 'users/super-admin-transaction-over-limit'), {
      name: 'Over limit', email: 'super-admin-transaction@example.com',
      role: 'sales_executive', active: true, tenantId: 'tenant-a'
    });
  }));
  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'growth' }));

  await assertSucceeds(addActiveSalesUser('sales-a'));
  await assertSucceeds(addActiveSalesUser('sales-b'));
  await assertSucceeds(addActiveSalesUser('sales-c'));
  await assertSucceeds(addActiveSalesUser('sales-d'));
  await assertSucceeds(addActiveSalesUser('business-additional-user'));
  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'starter' }));
  assert.equal((await getDoc(doc(db, 'workspaces/tenant-a'))).data().activeUserCount, 11);
  await assertSucceeds(getDoc(doc(db, 'users/sales-a')));

  const changeSalesAccess = (userId, active, seatLimitDeactivated = false) => runTransaction(db, async transaction => {
    const userRef = doc(db, `users/${userId}`);
    const workspaceRef = doc(db, 'workspaces/tenant-a');
    const [user, workspace] = await Promise.all([
      transaction.get(userRef),
      transaction.get(workspaceRef)
    ]);
    assert.equal(user.exists(), true);
    const activeUserCount = workspace.data().activeUserCount + (active ? 1 : -1);
    const activeRoleCounts = {
      ...workspace.data().activeRoleCounts,
      sales_executive: workspace.data().activeRoleCounts.sales_executive + (active ? 1 : -1)
    };
    transaction.update(workspaceRef, {
      activeUserCount,
      activeRoleCounts,
      updatedAt: new Date().toISOString()
    });
    transaction.update(doc(db, 'tenantDirectory/tenant-a'), {
      activeUserCount,
      activeRoleCounts,
      updatedAt: new Date().toISOString()
    });
    transaction.set(doc(db, 'workspaces/tenant-a/internal/seatChange'), {
      userId, action: active ? 'activate' : 'deactivate',
      updatedAt: new Date().toISOString()
    });
    transaction.update(userRef, { active, seatLimitDeactivated });
  });

  await assertSucceeds(changeSalesAccess('sales-a', false, true));
  assert.equal((await getDoc(doc(db, 'workspaces/tenant-a'))).data().activeUserCount, 10);
  await assertFails(changeSalesAccess('sales-a', true));
  await assertFails(setDoc(doc(db, 'users/over-limit'), {
    name: 'Over limit',
    email: 'over-limit@example.com',
    role: 'sales_executive',
    active: true,
    tenantId: 'tenant-a'
  }));
  await assertFails(addActiveSalesUser('over-limit-transaction'));

  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'growth' }));
  await assertSucceeds(changeSalesAccess('sales-a', true));
  for (let index = 1; index <= 10; index += 1) {
    await assertSucceeds(addActiveSalesUser(`growth-seat-${index}`));
  }
  assert.equal((await getDoc(doc(db, 'workspaces/tenant-a'))).data().activeUserCount, 21);
  await assertSucceeds(addActiveSalesUser('growth-unlimited-user'));
  await assertSucceeds(updateCompanyMetadata('tenant-a', { plan: 'scale' }));
  await assertSucceeds(addActiveSalesUser('legacy-scale-unlimited-user'));

});

test('enforces the plan-specific active role allocations', async () => {
  const db = testEnv.authenticatedContext('super-admin-a').firestore();
  const updateCompanyPlan = async plan => {
    const updatedAt = new Date().toISOString();
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces/tenant-c'), { plan, updatedAt });
    batch.update(doc(db, 'tenantDirectory/tenant-c'), { plan, updatedAt });
    await batch.commit();
  };
  const addActiveUser = (userId, role) => runTransaction(db, async transaction => {
    const userRef = doc(db, `users/${userId}`);
    const workspaceRef = doc(db, 'workspaces/tenant-c');
    const workspaceSnapshot = await transaction.get(workspaceRef);
    assert.equal((await transaction.get(userRef)).exists(), false);
    const workspace = workspaceSnapshot.data();
    const activeRoleCounts = {
      ...workspace.activeRoleCounts,
      [role]: workspace.activeRoleCounts[role] + 1
    };
    const activeUserCount = workspace.activeUserCount + 1;
    const updatedAt = new Date().toISOString();
    transaction.update(workspaceRef, { activeUserCount, activeRoleCounts, updatedAt });
    transaction.update(doc(db, 'tenantDirectory/tenant-c'), {
      activeUserCount, activeRoleCounts, updatedAt
    });
    transaction.set(doc(db, 'workspaces/tenant-c/internal/seatChange'), {
      userId, action: 'activate', updatedAt
    });
    transaction.set(userRef, {
      name: userId, email: `${userId}@example.com`, role, active: true, tenantId: 'tenant-c'
    });
  });
  const deactivateUser = (userId, role) => runTransaction(db, async transaction => {
    const userRef = doc(db, `users/${userId}`);
    const workspaceRef = doc(db, 'workspaces/tenant-c');
    const [userSnapshot, workspaceSnapshot] = await Promise.all([
      transaction.get(userRef), transaction.get(workspaceRef)
    ]);
    assert.equal(userSnapshot.data().active, true);
    const workspace = workspaceSnapshot.data();
    const activeRoleCounts = {
      ...workspace.activeRoleCounts,
      [role]: workspace.activeRoleCounts[role] - 1
    };
    const activeUserCount = workspace.activeUserCount - 1;
    const updatedAt = new Date().toISOString();
    transaction.update(workspaceRef, { activeUserCount, activeRoleCounts, updatedAt });
    transaction.update(doc(db, 'tenantDirectory/tenant-c'), {
      activeUserCount, activeRoleCounts, updatedAt
    });
    transaction.set(doc(db, 'workspaces/tenant-c/internal/seatChange'), {
      userId, action: 'deactivate', updatedAt
    });
    transaction.update(userRef, { active: false, seatLimitDeactivated: true });
  });
  const changeActiveRole = (userId, fromRole, toRole) => runTransaction(db, async transaction => {
    const userRef = doc(db, `users/${userId}`);
    const workspaceRef = doc(db, 'workspaces/tenant-c');
    const [userSnapshot, workspaceSnapshot] = await Promise.all([
      transaction.get(userRef), transaction.get(workspaceRef)
    ]);
    assert.equal(userSnapshot.data().active, true);
    const workspace = workspaceSnapshot.data();
    const activeRoleCounts = {
      ...workspace.activeRoleCounts,
      [fromRole]: workspace.activeRoleCounts[fromRole] - 1,
      [toRole]: workspace.activeRoleCounts[toRole] + 1
    };
    const updatedAt = new Date().toISOString();
    transaction.update(workspaceRef, { activeRoleCounts, updatedAt });
    transaction.update(doc(db, 'tenantDirectory/tenant-c'), { activeRoleCounts, updatedAt });
    transaction.set(doc(db, 'workspaces/tenant-c/internal/seatChange'), {
      userId, action: 'change-role', updatedAt
    });
    transaction.update(userRef, { role: toRole });
  });

  await updateCompanyPlan('starter');
  await assertSucceeds(addActiveUser('starter-sales-manager', 'sales_manager'));
  await assertSucceeds(addActiveUser('starter-project-manager', 'project_manager'));
  await assertFails(addActiveUser('starter-sales-executive', 'sales_executive'));
  await assertSucceeds(deactivateUser('starter-sales-manager', 'sales_manager'));
  await assertSucceeds(deactivateUser('starter-project-manager', 'project_manager'));

  await updateCompanyPlan('business');
  await assertSucceeds(addActiveUser('business-sales-executive-1', 'sales_executive'));
  await assertSucceeds(addActiveUser('business-sales-executive-2', 'sales_executive'));
  await assertFails(addActiveUser('business-sales-executive-3', 'sales_executive'));

  await updateCompanyPlan('growth');
  await assertSucceeds(addActiveUser('growth-sales-executive-1', 'sales_executive'));
  await assertSucceeds(addActiveUser('growth-sales-executive-2', 'sales_executive'));
  await assertSucceeds(addActiveUser('growth-sales-executive-3', 'sales_executive'));
  await assertSucceeds(changeActiveRole(
    'growth-sales-executive-1', 'sales_executive', 'project_executive'
  ));
  const updatedCounts = (await getDoc(doc(db, 'workspaces/tenant-c'))).data().activeRoleCounts;
  assert.equal(updatedCounts.sales_executive, 2);
  assert.equal(updatedCounts.project_executive, 1);
});

test('allows only a tenant Business Owner to manage the quotation logo', async () => {
  const ownerDb = testEnv.authenticatedContext('owner-a').firestore();
  const managerDb = testEnv.authenticatedContext('sales-manager-a').firestore();
  const otherOwnerDb = testEnv.authenticatedContext('owner-b').firestore();
  const workspace = doc(ownerDb, 'workspaces/tenant-a');
  const updatedAt = new Date().toISOString();

  await assertSucceeds(updateDoc(workspace, {
    quotationLogo: 'data:image/png;base64,AA==', updatedAt
  }));
  assert.equal((await getDoc(workspace)).data().quotationLogo,
    'data:image/png;base64,AA==');
  await assertSucceeds(updateDoc(workspace, { quotationLogo: '', updatedAt }));
  await assertFails(updateDoc(workspace, {
    quotationLogo: 'data:image/svg+xml;base64,AA==', updatedAt
  }));
  await assertFails(updateDoc(doc(managerDb, 'workspaces/tenant-a'), {
    quotationLogo: 'data:image/png;base64,AA==', updatedAt
  }));
  await assertFails(updateDoc(doc(otherOwnerDb, 'workspaces/tenant-a'), {
    quotationLogo: 'data:image/png;base64,AA==', updatedAt
  }));
});

test('allows only a tenant Business Owner to update company profile and quotation defaults', async () => {
  const ownerDb = testEnv.authenticatedContext('owner-a').firestore();
  const managerDb = testEnv.authenticatedContext('sales-manager-a').firestore();
  const profile = {
    address: '1 Solar Street', phone: '+91 9876543210', email: 'office@example.com',
    gstin: 'GSTIN123', authorizedSignatory: 'A. Owner'
  };
  const quotationDefaults = {
    scopeInclusions: 'Supply and installation included.',
    termsAndConditions: 'Valid for 30 days.'
  };
  const updatedAt = new Date().toISOString();
  const batch = writeBatch(ownerDb);
  batch.update(doc(ownerDb, 'workspaces/tenant-a'), {
    name: 'Updated Company', companyProfile: profile, quotationDefaults, updatedAt
  });
  batch.update(doc(ownerDb, 'tenantDirectory/tenant-a'), {
    name: 'Updated Company', updatedAt
  });
  await assertSucceeds(batch.commit());
  assert.equal((await getDoc(doc(ownerDb, 'workspaces/tenant-a'))).data().quotationDefaults.scopeInclusions,
    quotationDefaults.scopeInclusions);
  await assertFails(updateDoc(doc(managerDb, 'workspaces/tenant-a'), {
    companyProfile: profile, quotationDefaults, updatedAt
  }));
  await assertFails(updateDoc(doc(ownerDb, 'workspaces/tenant-a'), {
    companyProfile: { ...profile, address: 'x'.repeat(501) }, quotationDefaults, updatedAt
  }));
});

test('shares solar kits within a tenant and limits kit management to managers', async () => {
  const ownerA = testEnv.authenticatedContext('owner-a').firestore();
  const ownerB = testEnv.authenticatedContext('owner-b').firestore();
  const salesManager = testEnv.authenticatedContext('sales-manager-a').firestore();
  const salesExecutive = testEnv.authenticatedContext('sales-executive-a').firestore();

  await assertSucceeds(getDoc(doc(salesExecutive, 'solarKits/solar-kit-a')));
  await assertSucceeds(getDocs(query(
    collection(salesExecutive, 'solarKits'),
    where('tenantId', '==', 'tenant-a')
  )));
  await assertFails(getDoc(doc(ownerA, 'solarKits/solar-kit-b')));

  const newKit = doc(ownerA, 'solarKits/solar-kit-new');
  await assertSucceeds(setDoc(newKit, {
    tenantId: 'tenant-a', name: 'New Hybrid kit', shared: true
  }));
  await assertSucceeds(updateDoc(newKit, { name: 'Updated Hybrid kit' }));
  await assertSucceeds(getDoc(newKit));
  await assertFails(setDoc(doc(ownerB, 'solarKits/solar-kit-cross-tenant'), {
    tenantId: 'tenant-a', name: 'Cross-tenant kit', shared: true
  }));
  await assertSucceeds(updateDoc(doc(salesManager, 'solarKits/solar-kit-a'), {
    name: 'Manager-updated kit'
  }));
  const managerKit = doc(salesManager, 'solarKits/solar-kit-manager-created');
  await assertSucceeds(setDoc(managerKit, {
    tenantId: 'tenant-a', name: 'Manager-created kit', shared: true
  }));
  await assertSucceeds(updateDoc(managerKit, { name: 'Manager-updated kit' }));
  await assertFails(updateDoc(doc(salesExecutive, 'solarKits/solar-kit-a'), {
    name: 'Unauthorized update'
  }));
  await assertFails(setDoc(doc(salesExecutive, 'solarKits/solar-kit-executive-created'), {
    tenantId: 'tenant-a', name: 'Executive-created kit', shared: true
  }));
});

test('shares solar packages within a tenant and restricts package management to owners', async () => {
  const ownerA = testEnv.authenticatedContext('owner-a').firestore();
  const ownerB = testEnv.authenticatedContext('owner-b').firestore();
  const salesManager = testEnv.authenticatedContext('sales-manager-a').firestore();
  const salesExecutive = testEnv.authenticatedContext('sales-executive-a').firestore();

  await assertSucceeds(getDoc(doc(salesExecutive, 'solarPackages/package-a')));
  const newPackage = doc(ownerA, 'solarPackages/package-owner-created');
  await assertSucceeds(setDoc(newPackage, {
    tenantId: 'tenant-a', name: 'Owner package', status: 'Draft',
    assignedTo: 'owner-a', createdBy: 'owner-a'
  }));
  await assertSucceeds(updateDoc(newPackage, { name: 'Updated owner package' }));
  await assertFails(updateDoc(doc(ownerA, 'solarPackages/package-a'), {
    customerSellingPrice: 200000
  }));
  await assertSucceeds(updateDoc(doc(ownerA, 'solarPackages/package-a'), {
    status: 'Inactive', effectiveTo: '2026-11-16'
  }));
  await assertFails(setDoc(doc(salesManager, 'solarPackages/package-manager-created'), {
    tenantId: 'tenant-a', name: 'Manager package', status: 'Draft',
    assignedTo: 'sales-manager-a', createdBy: 'sales-manager-a'
  }));
  await assertFails(getDoc(doc(ownerB, 'solarPackages/package-a')));
});

test('applies the canonical team-role permissions and accepts legacy profile aliases', async () => {
  const salesManagerDb = testEnv.authenticatedContext('sales-manager-a').firestore();
  const salesExecutiveDb = testEnv.authenticatedContext('sales-executive-a').firestore();
  const projectManagerDb = testEnv.authenticatedContext('project-manager-a').firestore();
  const projectExecutiveDb = testEnv.authenticatedContext('project-executive-a').firestore();

  await assertSucceeds(getDoc(doc(salesManagerDb, 'leads/lead-a')));
  await assertSucceeds(getDoc(doc(salesManagerDb, 'users/sales-executive-a')));
  await assertFails(getDoc(doc(salesManagerDb, 'users/project-executive-a')));
  await assertSucceeds(updateDoc(doc(salesManagerDb, 'users/sales-executive-a'), {
    name: 'Updated Sales Executive'
  }));
  await assertFails(updateDoc(doc(salesManagerDb, 'users/sales-executive-a'), {
    role: 'project_executive'
  }));

  await assertSucceeds(getDoc(doc(projectManagerDb, 'leads/lead-a')));
  await assertSucceeds(getDoc(doc(projectManagerDb, 'users/sales-manager-a')));
  await assertSucceeds(getDoc(doc(projectManagerDb, 'users/sales-executive-a')));
  await assertSucceeds(getDoc(doc(projectManagerDb, 'users/project-executive-a')));

  await assertSucceeds(getDoc(doc(salesExecutiveDb, 'leads/lead-sales-executive')));
  await assertFails(getDoc(doc(salesExecutiveDb, 'leads/lead-a')));
  await assertSucceeds(getDoc(doc(projectExecutiveDb, 'leads/lead-project-executive')));
  await assertFails(getDoc(doc(projectExecutiveDb, 'leads/lead-a')));
});

test('requires a finance sequence when issuing invoices and freezes issued records', async () => {
  const db = testEnv.authenticatedContext('owner-b').firestore();
  const invoiceRef = doc(db, 'invoices/finance-invoice-b');
  const sequenceRef = doc(db, 'invoiceSequences/tenant-b/years/2025');
  await assertSucceeds(setDoc(invoiceRef, {
    tenantId: 'tenant-b',
    assignedTo: 'owner-b',
    createdBy: 'owner-b',
    createdAt: new Date().toISOString(),
    invoiceNo: '',
    status: 'Draft'
  }));
  await assertFails(updateDoc(invoiceRef, {
    invoiceNo: 'INV/2025-26/0001',
    financialYear: '2025',
    sequence: 1,
    status: 'Issued'
  }));

  await assertSucceeds(runTransaction(db, async transaction => {
    const invoice = await transaction.get(invoiceRef);
    assert.equal(invoice.data().status, 'Draft');
    transaction.set(sequenceRef, {
      tenantId: 'tenant-b',
      financialYear: '2025',
      value: 1
    });
    transaction.update(invoiceRef, {
      invoiceNo: 'INV/2025-26/0001',
      financialYear: '2025',
      sequence: 1,
      status: 'Issued',
      issuedAt: new Date().toISOString(),
      issuedBy: 'owner-b'
    });
  }));
  await assertFails(updateDoc(invoiceRef, { totalAmount: 1 }));
  await assertFails(updateDoc(sequenceRef, { value: 3 }));
});

test('requires a tenant-scoped sequence and enforces quotation status transitions', async () => {
  const db = testEnv.authenticatedContext('owner-b').firestore();
  const quotationRef = doc(db, 'quotations/sequence-quotation-b');
  const sequenceRef = doc(db, 'quotationSequences/tenant-b');
  const quotation = {
    tenantId: 'tenant-b',
    assignedTo: 'owner-b',
    createdBy: 'owner-b',
    createdAt: new Date().toISOString(),
    status: 'Draft',
    sequence: 1,
    quotationNumber: 'Q-001'
  };

  await assertFails(setDoc(quotationRef, quotation));
  await assertSucceeds(runTransaction(db, async transaction => {
    transaction.set(sequenceRef, {
      tenantId: 'tenant-b',
      value: 1,
      latestQuotationId: 'sequence-quotation-b',
      updatedAt: new Date().toISOString()
    });
    transaction.set(quotationRef, quotation);
  }));
  await assertFails(updateDoc(quotationRef, { status: 'Sent' }));
  await assertSucceeds(updateDoc(quotationRef, { status: 'Approved' }));
  await assertSucceeds(updateDoc(quotationRef, { status: 'Sent' }));
  await assertFails(updateDoc(sequenceRef, { value: 3 }));
});

test('restricts quotation approval to managers and blocks skipped lifecycle steps', async () => {
  const quotationRef = doc(testEnv.authenticatedContext('sales-executive-a').firestore(), 'quotations/status-quotation-a');
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'quotations/status-quotation-a'), {
      tenantId: 'tenant-a',
      assignedTo: 'sales-executive-a',
      createdBy: 'owner-a',
      status: 'Draft'
    });
  });

  await assertFails(updateDoc(quotationRef, { status: 'Approved' }));
  await assertFails(updateDoc(quotationRef, { status: 'Sent' }));
  await assertSucceeds(updateDoc(
    doc(testEnv.authenticatedContext('owner-a').firestore(), 'quotations/status-quotation-a'),
    { status: 'Approved' }
  ));
  await assertSucceeds(updateDoc(quotationRef, { status: 'Sent' }));
});

test('keeps finance documents tenant-isolated and confirmed payments immutable', async () => {
  const ownerB = testEnv.authenticatedContext('owner-b').firestore();
  const ownerA = testEnv.authenticatedContext('owner-a').firestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), 'invoices/invoice-a'), {
      tenantId: 'tenant-a',
      assignedTo: 'owner-a',
      status: 'Issued'
    });
  });
  const paymentRef = doc(ownerB, 'payments/finance-payment-b');
  await assertSucceeds(setDoc(paymentRef, {
    tenantId: 'tenant-b',
    assignedTo: 'owner-b',
    createdBy: 'owner-b',
    status: 'Promised',
    amount: 125
  }));
  await assertSucceeds(updateDoc(paymentRef, {
    status: 'Verified',
    verifiedBy: 'owner-b',
    verifiedAt: new Date().toISOString()
  }));
  await assertFails(updateDoc(paymentRef, { amount: 500 }));
  await assertFails(getDoc(doc(ownerA, 'payments/finance-payment-b')));
  await assertFails(getDoc(doc(ownerB, 'invoices/invoice-a')));
});

test('limits technical installation updates to valid submission and supervisor review transitions', async () => {
  const technician = testEnv.authenticatedContext('project-executive-a').firestore();
  const manager = testEnv.authenticatedContext('project-manager-a').firestore();
  const technicalRef = doc(technician, 'technicalInstallations/installation-technician-a');
  await assertSucceeds(setDoc(technicalRef, {
    tenantId: 'tenant-a',
    projectId: 'installation-technician-a',
    assignedTo: 'project-executive-a',
    createdBy: 'project-executive-a',
    status: 'DRAFT',
    version: 1,
    fields: {},
    panelSerials: [],
    equipmentChecks: {},
    qualityChecks: {},
    photos: {},
    completedSteps: [],
    signatureData: '',
    auditTrail: []
  }));
  await assertFails(updateDoc(technicalRef, {
    status: 'APPROVED',
    approvedBy: 'project-executive-a',
    version: 2
  }));
  await assertFails(updateDoc(
    doc(manager, 'technicalInstallations/installation-technician-a'),
    { status: 'APPROVED', approvedBy: 'project-manager-a', version: 2 }
  ));
  await assertSucceeds(updateDoc(technicalRef, {
    status: 'AWAITING_REVIEW',
    submittedBy: 'project-executive-a',
    submittedAt: new Date().toISOString(),
    version: 2
  }));
  await assertFails(updateDoc(technicalRef, {
    status: 'CHANGES_REQUESTED',
    changeRequest: 'Technician cannot review submitted records.',
    version: 3
  }));
  await assertSucceeds(updateDoc(
    doc(manager, 'technicalInstallations/installation-technician-a'),
    {
      status: 'APPROVED',
      approvedBy: 'project-manager-a',
      approvedAt: new Date().toISOString(),
      version: 3
    }
  ));
  await assertFails(updateDoc(
    doc(manager, 'technicalInstallations/installation-technician-a'),
    { status: 'DRAFT', version: 4 }
  ));
});

test('requires a tenant-scoped sequence number when creating a project', async () => {
  const db = testEnv.authenticatedContext('owner-a').firestore();
  const projectRef = doc(db, 'installations/P-001');
  const sequenceRef = doc(db, 'projectSequences/tenant-a');
  const batch = writeBatch(db);
  batch.set(projectRef, {
    tenantId: 'tenant-a',
    projectNo: 'P-001',
    sequence: 1,
    leadId: 'lead-a',
    assignedTo: 'owner-a',
    createdBy: 'owner-a'
  });
  batch.set(sequenceRef, {
    tenantId: 'tenant-a',
    value: 1,
    latestProjectId: 'P-001',
    updatedBy: 'owner-a',
    updatedAt: new Date().toISOString()
  });
  await assertSucceeds(batch.commit());

  await assertFails(setDoc(doc(db, 'installations/PROJECT-arbitrary'), {
    tenantId: 'tenant-a',
    projectNo: 'PROJECT-arbitrary',
    sequence: 2,
    leadId: 'lead-a',
    assignedTo: 'owner-a',
    createdBy: 'owner-a'
  }));
});
