
import { supabase } from "../lib/supabase";
import type { GroupMember } from "../types/member";
/* =====================================================
   TYPES
===================================================== */

export type MonthlyBudget = {
  id: string;
  group_id: string;
  budget_month: string;
  budget_amount: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type CategoryBudget = {
  id: string;
  group_id: string;
  category_id: string;
  budget_month: string;
  budget_amount: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type CategorySpending = {
  category_id: string;
  spent_amount: number;
};

export type BudgetOverview = {
  overallBudget: MonthlyBudget | null;
  categoryBudgets: CategoryBudget[];
  totalSpent: number;
  categorySpending: CategorySpending[];
};

/* =====================================================
   HELPERS
===================================================== */

/**
 * Returns the first day of the selected month
 * in YYYY-MM-DD format.
 *
 * Example: October 2026 -> 2026-10-01
 */
export function getBudgetMonth(
  year: number,
  monthIndex: number
): string {
  const month = String(monthIndex + 1).padStart(2, "0");

  return `${year}-${month}-01`;
}

/**
 * Returns the start and end dates for a month.
 * The end date is exclusive.
 *
 * Example:
 * October 2026:
 * 2026-10-01 <= transaction_at < 2026-11-01
 */
function getMonthRange(
  budgetMonth: string
): {
  start: string;
  end: string;
} {
  const [year, month] = budgetMonth
    .split("-")
    .map(Number);

  const start = `${year}-${String(month).padStart(2, "0")}-01`;

  const nextMonthDate = new Date(
    Date.UTC(year, month, 1)
  );

  const end = [
    nextMonthDate.getUTCFullYear(),
    String(nextMonthDate.getUTCMonth() + 1).padStart(2, "0"),
    "01",
  ].join("-");

  return {
    start,
    end,
  };
}

/* =====================================================
   LOAD OVERALL MONTHLY BUDGET
===================================================== */

export async function loadMonthlyBudget(
  groupId: string,
  budgetMonth: string
): Promise<MonthlyBudget | null> {
  const { data, error } = await supabase
    .from("monthly_budgets")
    .select("*")
    .eq("group_id", groupId)
    .eq("budget_month", budgetMonth)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  return {
    ...data,
    budget_amount: Number(data.budget_amount),
  } as MonthlyBudget;
}

/* =====================================================
   LOAD CATEGORY MONTHLY BUDGETS
===================================================== */

export async function loadCategoryBudgets(
  groupId: string,
  budgetMonth: string
): Promise<CategoryBudget[]> {
  const { data, error } = await supabase
    .from("category_budgets")
    .select("*")
    .eq("group_id", groupId)
    .eq("budget_month", budgetMonth)
    .order("created_at", {
      ascending: true,
    });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => ({
    ...row,
    budget_amount: Number(row.budget_amount),
  })) as CategoryBudget[];
}

/* =====================================================
   CALCULATE OVERALL CASH-OUT SPENDING
===================================================== */

export async function loadMonthlySpending(
  groupId: string,
  budgetMonth: string
): Promise<number> {
  const { start, end } = getMonthRange(budgetMonth);

  const { data, error } = await supabase
    .from("transactions")
    .select("amount")
    .eq("group_id", groupId)
    .eq("entry_type", "cash_out")
    .is("deleted_at", null)
    .gte("transaction_at", start)
    .lt("transaction_at", end);

  if (error) {
    throw error;
  }

  return (data ?? []).reduce(
    (total, row) => total + Number(row.amount),
    0
  );
}

/* =====================================================
   CALCULATE SPENDING BY CATEGORY
===================================================== */

export async function loadCategorySpending(
  groupId: string,
  budgetMonth: string
): Promise<CategorySpending[]> {
  const { start, end } = getMonthRange(budgetMonth);

  const { data, error } = await supabase
    .from("transactions")
    .select("category_id, amount")
    .eq("group_id", groupId)
    .eq("entry_type", "cash_out")
    .is("deleted_at", null)
    .gte("transaction_at", start)
    .lt("transaction_at", end);

  if (error) {
    throw error;
  }

  const totals = new Map<string, number>();

  for (const row of data ?? []) {
    const categoryId = row.category_id;
    const amount = Number(row.amount);

    totals.set(
      categoryId,
      (totals.get(categoryId) ?? 0) + amount
    );
  }

  return Array.from(
    totals,
    ([category_id, spent_amount]) => ({
      category_id,
      spent_amount,
    })
  );
}

/* =====================================================
   LOAD COMPLETE BUDGET OVERVIEW
===================================================== */

export async function loadBudgetOverview(
  groupId: string,
  budgetMonth: string
): Promise<BudgetOverview> {
  const [
    overallBudget,
    categoryBudgets,
    totalSpent,
    categorySpending,
  ] = await Promise.all([
    loadMonthlyBudget(groupId, budgetMonth),
    loadCategoryBudgets(groupId, budgetMonth),
    loadMonthlySpending(groupId, budgetMonth),
    loadCategorySpending(groupId, budgetMonth),
  ]);

  return {
    overallBudget,
    categoryBudgets,
    totalSpent,
    categorySpending,
  };
}


/* =====================================================
   CREATE OVERALL MONTHLY BUDGET
===================================================== */

type SaveMonthlyBudgetInput = {
  groupId: string;
  budgetMonth: string;
  budgetAmount: number;
};

export async function createMonthlyBudget({
  groupId,
  budgetMonth,
  budgetAmount,
}: SaveMonthlyBudgetInput): Promise<void> {
  const { error } = await supabase
    .from("monthly_budgets")
    .insert({
      group_id: groupId,
      budget_month: budgetMonth,
      budget_amount: budgetAmount,
    });

  if (error) {
    throw error;
  }
}

/* =====================================================
   UPDATE OVERALL MONTHLY BUDGET
===================================================== */

export async function updateMonthlyBudget(
  budgetId: string,
  groupId: string,
  budgetMonth: string,
  budgetAmount: number
): Promise<void> {
  const { error } = await supabase
    .from("monthly_budgets")
    .update({
      budget_month: budgetMonth,
      budget_amount: budgetAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", budgetId)
    .eq("group_id", groupId);

  if (error) {
    throw error;
  }
}

/* =====================================================
   DELETE OVERALL MONTHLY BUDGET
===================================================== */

export async function deleteMonthlyBudget(
  budgetId: string,
  groupId: string
): Promise<void> {
  const { error } = await supabase
    .from("monthly_budgets")
    .delete()
    .eq("id", budgetId)
    .eq("group_id", groupId);

  if (error) {
    throw error;
  }
}

/* =====================================================
   CREATE CATEGORY MONTHLY BUDGET
===================================================== */

type SaveCategoryBudgetInput = {
  groupId: string;
  categoryId: string;
  budgetMonth: string;
  budgetAmount: number;
};

export async function createCategoryBudget({
  groupId,
  categoryId,
  budgetMonth,
  budgetAmount,
}: SaveCategoryBudgetInput): Promise<void> {
  const { error } = await supabase
    .from("category_budgets")
    .insert({
      group_id: groupId,
      category_id: categoryId,
      budget_month: budgetMonth,
      budget_amount: budgetAmount,
    });

  if (error) {
    throw error;
  }
}

/* =====================================================
   UPDATE CATEGORY MONTHLY BUDGET
===================================================== */

export async function updateCategoryBudget(
  budgetId: string,
  groupId: string,
  categoryId: string,
  budgetMonth: string,
  budgetAmount: number
): Promise<void> {
  const { error } = await supabase
    .from("category_budgets")
    .update({
      category_id: categoryId,
      budget_month: budgetMonth,
      budget_amount: budgetAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", budgetId)
    .eq("group_id", groupId);

  if (error) {
    throw error;
  }
}

/* =====================================================
   DELETE CATEGORY MONTHLY BUDGET
===================================================== */

export async function deleteCategoryBudget(
  budgetId: string,
  groupId: string
): Promise<void> {
  const { error } = await supabase
    .from("category_budgets")
    .delete()
    .eq("id", budgetId)
    .eq("group_id", groupId);

  if (error) {
    throw error;
  }
}

/* =========================================
   MEMBER BUDGET TYPES
========================================= */

export type MemberMonthlyBudget = {
  id: string;
  group_id: string;
  member_id: string;
  budget_month: string;
  budget_amount: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type MemberCategoryBudget = {
  id: string;
  group_id: string;
  member_id: string;
  category_id: string;
  budget_month: string;
  budget_amount: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

/* =========================================
   MEMBER BUDGET VIEW TYPES
========================================= */

export type MemberMonthlyBudgetView = {
  budget: MemberMonthlyBudget;
  member: GroupMember;
  spent: number;
  percentage: number;
};

export type MemberCategoryBudgetView = {
  budget: MemberCategoryBudget;
  member: GroupMember;
  category: {
    id: string;
    name: string;
  };
  spent: number;
  percentage: number;
};

/* =========================================
   MEMBER BUDGET LOADING FUNCTIONS
========================================= */

/**
 * Load monthly budgets for members of a Cash Book.
 */
export async function loadMemberMonthlyBudgets(
  groupId: string,
  budgetMonth: string
): Promise<MemberMonthlyBudget[]> {
  const { data, error } = await supabase
    .from("member_monthly_budgets")
    .select("*")
    .eq("group_id", groupId)
    .eq("budget_month", budgetMonth)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(
      "Unable to load member monthly budgets.",
      error
    );

    throw new Error(
      "Unable to load member monthly budgets."
    );
  }

  return (data ?? []).map((item) => ({
    ...item,
    budget_amount: Number(item.budget_amount),
  })) as MemberMonthlyBudget[];
}

/**
 * Load category-wise budgets for members.
 */
export async function loadMemberCategoryBudgets(
  groupId: string,
  budgetMonth: string
): Promise<MemberCategoryBudget[]> {
  const { data, error } = await supabase
    .from("member_category_budgets")
    .select("*")
    .eq("group_id", groupId)
    .eq("budget_month", budgetMonth)
    .order("created_at", { ascending: false });

  if (error) {
    console.error(
      "Unable to load member category budgets.",
      error
    );

    throw new Error(
      "Unable to load member category budgets."
    );
  }

  return (data ?? []).map((item) => ({
    ...item,
    budget_amount: Number(item.budget_amount),
  })) as MemberCategoryBudget[];
}

/* =========================================
   MEMBER SPENDING TYPES
========================================= */

export type MemberMonthlySpending = Record<
  string,
  number
>;

export type MemberCategorySpending = Record<
  string,
  number
>;

/**
 * Get the beginning and end of a budget month.
 *
 * The end date is exclusive, so transactions
 * on the first day of the next month are excluded.
 */
function getMemberBudgetDateRange(
  budgetMonth: string
) {
  const startDate = `${budgetMonth}T00:00:00.000Z`;

  const nextMonth = new Date(
    `${budgetMonth}T00:00:00.000Z`
  );

  nextMonth.setUTCMonth(
    nextMonth.getUTCMonth() + 1
  );

  return {
    startDate,
    endDate: nextMonth.toISOString(),
  };
}

/**
 * Load monthly cash-out spending grouped by member.
 *
 * Result example:
 * {
 *   "member-id-1": 2500,
 *   "member-id-2": 1800
 * }
 */
export async function loadMemberMonthlySpending(
  groupId: string,
  budgetMonth: string
): Promise<MemberMonthlySpending> {
  const { startDate, endDate } =
    getMemberBudgetDateRange(budgetMonth);

  const { data, error } = await supabase
    .from("transactions")
    .select("member_id, amount")
    .eq("group_id", groupId)
    .eq("entry_type", "cash_out")
    .is("deleted_at", null)
    .gte("transaction_at", startDate)
    .lt("transaction_at", endDate);

  if (error) {
    console.error(
      "Unable to load member monthly spending.",
      error
    );

    throw new Error(
      "Unable to load member monthly spending."
    );
  }

  const spending: MemberMonthlySpending = {};

  for (const transaction of data ?? []) {
    if (!transaction.member_id) {
      continue;
    }

    const memberId = transaction.member_id;

    spending[memberId] =
      (spending[memberId] ?? 0) +
      Number(transaction.amount);
  }

  return spending;
}

/**
 * Load category-wise cash-out spending grouped
 * by member and category.
 *
 * Key format: memberId:categoryId
 *
 * Example:
 * {
 *   "member-id-1:category-id-1": 500,
 *   "member-id-1:category-id-2": 750
 * }
 */
export async function loadMemberCategorySpending(
  groupId: string,
  budgetMonth: string
): Promise<MemberCategorySpending> {
  const { startDate, endDate } =
    getMemberBudgetDateRange(budgetMonth);

  const { data, error } = await supabase
    .from("transactions")
    .select("member_id, category_id, amount")
    .eq("group_id", groupId)
    .eq("entry_type", "cash_out")
    .is("deleted_at", null)
    .gte("transaction_at", startDate)
    .lt("transaction_at", endDate);

  if (error) {
    console.error(
      "Unable to load member category spending.",
      error
    );

    throw new Error(
      "Unable to load member category spending."
    );
  }

  const spending: MemberCategorySpending = {};

  for (const transaction of data ?? []) {
    if (
      !transaction.member_id ||
      !transaction.category_id
    ) {
      continue;
    }

    const key =
      `${transaction.member_id}:${transaction.category_id}`;

    spending[key] =
      (spending[key] ?? 0) +
      Number(transaction.amount);
  }

  return spending;
}

/* =========================================
   MEMBER MONTHLY BUDGET CRUD
========================================= */

export async function createMemberMonthlyBudget(
  groupId: string,
  memberId: string,
  budgetMonth: string,
  budgetAmount: number
): Promise<MemberMonthlyBudget> {
  if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
    throw new Error("Budget amount must be greater than zero.");
  }

  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) {
    throw new Error("Unable to determine the logged in user.");
  }

  const { data, error } = await supabase
    .from("member_monthly_budgets")
    .insert({
      group_id: groupId,
      member_id: memberId,
      budget_month: budgetMonth,
      budget_amount: budgetAmount,
      created_by: authData.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    console.error("Unable to create member monthly budget.", error);
    throw new Error(error?.message ?? "Unable to create member monthly budget.");
  }

  return {
    ...data,
    budget_amount: Number(data.budget_amount),
  } as MemberMonthlyBudget;
}

export async function updateMemberMonthlyBudget(
  budgetId: string,
  budgetAmount: number
): Promise<MemberMonthlyBudget> {
  if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
    throw new Error("Budget amount must be greater than zero.");
  }

  const { data, error } = await supabase
    .from("member_monthly_budgets")
    .update({
      budget_amount: budgetAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", budgetId)
    .select("*")
    .single();

  if (error || !data) {
    console.error("Unable to update member monthly budget.", error);
    throw new Error(error?.message ?? "Unable to update member monthly budget.");
  }

  return {
    ...data,
    budget_amount: Number(data.budget_amount),
  } as MemberMonthlyBudget;
}

export async function deleteMemberMonthlyBudget(
  budgetId: string
): Promise<void> {
  const { error } = await supabase
    .from("member_monthly_budgets")
    .delete()
    .eq("id", budgetId);

  if (error) {
    console.error("Unable to delete member monthly budget.", error);
    throw new Error(error.message);
  }
}

/* =========================================
   MEMBER CATEGORY BUDGET CRUD
========================================= */

export async function createMemberCategoryBudget(
  groupId: string,
  memberId: string,
  categoryId: string,
  budgetMonth: string,
  budgetAmount: number
): Promise<MemberCategoryBudget> {
  if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
    throw new Error("Budget amount must be greater than zero.");
  }

  const { data: authData, error: authError } =
    await supabase.auth.getUser();

  if (authError || !authData.user) {
    throw new Error("Unable to determine the logged in user.");
  }

  const { data, error } = await supabase
    .from("member_category_budgets")
    .insert({
      group_id: groupId,
      member_id: memberId,
      category_id: categoryId,
      budget_month: budgetMonth,
      budget_amount: budgetAmount,
      created_by: authData.user.id,
    })
    .select("*")
    .single();

  if (error || !data) {
    console.error("Unable to create member category budget.", error);
    throw new Error(error?.message ?? "Unable to create member category budget.");
  }

  return {
    ...data,
    budget_amount: Number(data.budget_amount),
  } as MemberCategoryBudget;
}

export async function updateMemberCategoryBudget(
  budgetId: string,
  budgetAmount: number
): Promise<MemberCategoryBudget> {
  if (!Number.isFinite(budgetAmount) || budgetAmount <= 0) {
    throw new Error("Budget amount must be greater than zero.");
  }

  const { data, error } = await supabase
    .from("member_category_budgets")
    .update({
      budget_amount: budgetAmount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", budgetId)
    .select("*")
    .single();

  if (error || !data) {
    console.error("Unable to update member category budget.", error);
    throw new Error(error?.message ?? "Unable to update member category budget.");
  }

  return {
    ...data,
    budget_amount: Number(data.budget_amount),
  } as MemberCategoryBudget;
}

export async function deleteMemberCategoryBudget(
  budgetId: string
): Promise<void> {
  const { error } = await supabase
    .from("member_category_budgets")
    .delete()
    .eq("id", budgetId);

  if (error) {
    console.error("Unable to delete member category budget.", error);
    throw new Error(error.message);
  }
}