
import { useState, useEffect } from "react";
import "./../styles/ReportsPage.css";

import { useCashBook } from "../hooks/useCashBook";

import { loadTransactions } from "../services/transactionService";

import type { Transaction } from "../types/transaction";
import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Cell,
    Legend,
} from "recharts";

type ReportType =
  | "incomeExpense"
  | "memberWise"
  | "categoryWise"
  | "monthlyTrends"
  | "transactionDetails";

type ReportCard = {
  id: ReportType;
  title: string;
  description: string;
  icon: string;
  color: string;
};

type ReportDateFilter =
  | "thisMonth"
  | "lastMonth"
  | "last3Months"
  | "thisYear"
  | "custom"
  | "allTime";

const reportCards: ReportCard[] = [
  {
    id: "incomeExpense",
    title: "Income vs Expense",
    description:
      "Compare total cash-in, cash-out and net balance.",
    icon: "↔",
    color: "green",
  },
  {
    id: "memberWise",
    title: "Member-wise Report",
    description:
      "View income and expenses contributed by each member.",
    icon: "👥",
    color: "blue",
  },
  {
    id: "categoryWise",
    title: "Category-wise Report",
    description:
      "Analyse expenses across different categories.",
    icon: "◉",
    color: "orange",
  },
  {
    id: "monthlyTrends",
    title: "Monthly Trends",
    description:
      "Compare monthly income and expenses over time.",
    icon: "▥",
    color: "purple",
  },
  {
    id: "transactionDetails",
    title: "Detailed Transaction Report",
    description:
      "View and filter individual financial transactions.",
    icon: "▤",
    color: "teal",
  },
];

function ReportsPage() {
  const [selectedReport, setSelectedReport] =
    useState<ReportType | null>(null);
  const {
    selectedCashBook,
  } = useCashBook();

  const [transactions, setTransactions] =
    useState<Transaction[]>([]);

  const [dateFilter, setDateFilter] =
  useState<ReportDateFilter>("thisMonth");

const [customStartDate, setCustomStartDate] =
  useState("");

const [customEndDate, setCustomEndDate] =
  useState("");

  const [loadingTransactions, setLoadingTransactions] =
    useState(false);

  const [transactionError, setTransactionError] =
    useState<string | null>(null);

  
const [transactionSearch, setTransactionSearch] = useState("");

const [transactionTypeFilter, setTransactionTypeFilter] =
    useState<"all" | "cash_in" | "cash_out">("all");


  const activeReport = reportCards.find(
    (report) => report.id === selectedReport
  );

  const formatCurrency = (amount: number): string =>
    `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  useEffect(() => {
    let isMounted = true;

    async function fetchTransactions() {
      if (!selectedCashBook?.id) {
        setTransactions([]);
        return;
      }

      try {
        setLoadingTransactions(true);
        setTransactionError(null);

        const data = await loadTransactions(
          selectedCashBook.id
        );

        if (isMounted) {
          setTransactions(data);
        }
      } catch (error) {
        if (isMounted) {
          setTransactionError(
            error instanceof Error
              ? error.message
              : "Unable to load transactions."
          );
        }
      } finally {
        if (isMounted) {
          setLoadingTransactions(false);
        }
      }
    }

    void fetchTransactions();

    return () => {
      isMounted = false;
    };
  }, [selectedCashBook?.id]);

  const today = new Date();

  function getMonthStart(date: Date): Date {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      1
    );
  }

  function getDateRange(): {
    start: Date | null;
    end: Date | null;
  } {
    const end = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      23, 59, 59, 999
    );

    switch (dateFilter) {
      case "thisMonth":
        return {
          start: getMonthStart(today),
          end,
        };

      case "lastMonth":
        return {
          start: new Date(
            today.getFullYear(),
            today.getMonth() - 1,
            1
          ),
          end: new Date(
            today.getFullYear(),
            today.getMonth(),
            0,
            23, 59, 59, 999
          ),
        };

      case "last3Months":
        return {
          start: new Date(
            today.getFullYear(),
            today.getMonth() - 2,
            1
          ),
          end,
        };

      case "thisYear":
        return {
          start: new Date(
            today.getFullYear(),
            0,
            1
          ),
          end,
        };

      case "custom":
        if (!customStartDate || !customEndDate) {
          return {
            start: null,
            end: null,
          };
        }

        return {
          start: new Date(
            `${customStartDate}T00:00:00`
          ),
          end: new Date(
            `${customEndDate}T23:59:59.999`
          ),
        };

      case "allTime":
      default:
        return {
          start: null,
          end: null,
        };
    }
  }

  const dateRange = getDateRange();

  const filteredTransactions = transactions.filter(
    (transaction) => {
      const transactionDate = new Date(
        transaction.transaction_at
      );

      if (
        dateRange.start &&
        transactionDate < dateRange.start
      ) {
        return false;
      }

      if (
        dateRange.end &&
        transactionDate > dateRange.end
      ) {
        return false;
      }

      return true;
    }
  );

  const monthlyTrendData = (() => {
    const transactionDates = filteredTransactions
        .map((transaction) =>
            new Date(transaction.transaction_at)
        )
        .filter((date) => !Number.isNaN(date.getTime()));

    let startDate = dateRange.start;
    let endDate = dateRange.end;

    // For All Time, determine the first and last
    // transaction months automatically.
    if (
        dateFilter === "allTime" &&
        transactionDates.length > 0
    ) {
        startDate = new Date(
            Math.min(...transactionDates.map(date => date.getTime()))
        );

        endDate = new Date(
            Math.max(...transactionDates.map(date => date.getTime()))
        );
    }

    if (!startDate || !endDate) {
        return [];
    }

    const monthlyData = new Map<
        string,
        {
            month: string;
            income: number;
            expense: number;
        }
    >();

    const cursor = new Date(
        startDate.getFullYear(),
        startDate.getMonth(),
        1
    );

    const lastMonth = new Date(
        endDate.getFullYear(),
        endDate.getMonth(),
        1
    );

    // Create entries for every month, including months
    // without transactions.
    while (cursor <= lastMonth) {
        const key = `${cursor.getFullYear()}-${String(
            cursor.getMonth() + 1
        ).padStart(2, "0")}`;

        monthlyData.set(key, {
            month: cursor.toLocaleDateString("en-IN", {
                month: "short",
                year: "numeric",
            }),
            income: 0,
            expense: 0,
        });

        cursor.setMonth(cursor.getMonth() + 1);
    }

    // Add transaction amounts to their respective months.
    filteredTransactions.forEach((transaction) => {
        const transactionDate = new Date(
            transaction.transaction_at
        );

        const key = `${transactionDate.getFullYear()}-${String(
            transactionDate.getMonth() + 1
        ).padStart(2, "0")}`;

        const monthData = monthlyData.get(key);

        if (!monthData) return;

        if (transaction.entry_type === "cash_in") {
            monthData.income += transaction.amount;
        } else {
            monthData.expense += transaction.amount;
        }
    });

    return Array.from(monthlyData.values());
})();

  const totalIncome = filteredTransactions
    .filter(
      (transaction) =>
        transaction.entry_type === "cash_in"
    )
    .reduce(
      (total, transaction) =>
        total + transaction.amount,
      0
    );

  const totalExpense = filteredTransactions
    .filter(
      (transaction) =>
        transaction.entry_type === "cash_out"
    )
    .reduce(
      (total, transaction) =>
        total + transaction.amount,
      0
    );

  const netBalance = totalIncome - totalExpense;

  const incomeExpenseChartData = [
    {
        name: "Income",
        amount: totalIncome,
        fill: "#16a34a",
    },
    {
        name: "Expense",
        amount: totalExpense,
        fill: "#dc2626",
    },
];


const memberWiseData = (() => {
    const memberMap = new Map<
        string,
        {
            member: string;
            income: number;
            expense: number;
            transactionCount: number;
        }
    >();

    filteredTransactions.forEach((transaction) => {
        const memberName =
            transaction.member_name?.trim() || "Unknown Member";

        const existing = memberMap.get(memberName) ?? {
            member: memberName,
            income: 0,
            expense: 0,
            transactionCount: 0,
        };

        if (transaction.entry_type === "cash_in") {
            existing.income += transaction.amount;
        } else {
            existing.expense += transaction.amount;
        }

        existing.transactionCount += 1;

        memberMap.set(memberName, existing);
    });

    return Array.from(memberMap.values())
        .map((member) => ({
            ...member,
            netBalance: member.income - member.expense,
        }))
        .sort((a, b) => b.transactionCount - a.transactionCount);
})();


const categoryWiseData = (() => {
    const categoryMap = new Map<
        string,
        {
            category: string;
            amount: number;
            transactionCount: number;
        }
    >();

    const expenseTransactions = filteredTransactions.filter(
        (transaction) => transaction.entry_type === "cash_out"
    );

    expenseTransactions.forEach((transaction) => {
        const categoryName =
            transaction.category_name?.trim() || "Uncategorized";

        const existing = categoryMap.get(categoryName) ?? {
            category: categoryName,
            amount: 0,
            transactionCount: 0,
        };

        existing.amount += transaction.amount;
        existing.transactionCount += 1;

        categoryMap.set(categoryName, existing);
    });

    const total = expenseTransactions.reduce(
        (sum, transaction) => sum + transaction.amount,
        0
    );

    return Array.from(categoryMap.values())
        .map((category) => ({
            ...category,
            percentage:
                total > 0 ? (category.amount / total) * 100 : 0,
        }))
        .sort((a, b) => b.amount - a.amount);
})();

const totalCategoryExpense = categoryWiseData.reduce(
    (total, category) => total + category.amount,
    0
);

const totalExpenseTransactions = categoryWiseData.reduce(
    (total, category) => total + category.transactionCount,
    0
);

const detailedReportTransactions = filteredTransactions
    .filter((transaction) => {
        if (
            transactionTypeFilter !== "all" &&
            transaction.entry_type !== transactionTypeFilter
        ) {
            return false;
        }

        const search = transactionSearch.trim().toLowerCase();

        if (!search) return true;

        return [
            transaction.member_name,
            transaction.category_name,
            transaction.payment_mode_name,
            transaction.notes ?? "",
        ].some((value) =>
            value?.toLowerCase().includes(search)
        );
    })
    .sort(
        (a, b) =>
            new Date(b.transaction_at).getTime() -
            new Date(a.transaction_at).getTime()
    );

const detailedTotalIncome = detailedReportTransactions
    .filter((transaction) => transaction.entry_type === "cash_in")
    .reduce((total, transaction) => total + transaction.amount, 0);

const detailedTotalExpense = detailedReportTransactions
    .filter((transaction) => transaction.entry_type === "cash_out")
    .reduce((total, transaction) => total + transaction.amount, 0);


  function renderReportContent() {
    if (!activeReport) return null;

    if (selectedReport === "incomeExpense") {
      return (
        <div className="income-expense-report">

          {loadingTransactions ? (
            <p>Loading report...</p>
          ) : transactionError ? (
            <p className="report-error">
              {transactionError}
            </p>
          ) : (
            <>

              {/* <div className="report-date-filters">

                <select
                  value={dateFilter}
                  onChange={(event) =>
                    setDateFilter(
                      event.target.value as ReportDateFilter
                    )
                  }
                >
                  <option value="thisMonth">This Month</option>
                  <option value="lastMonth">Last Month</option>
                  <option value="last3Months">Last 3 Months</option>
                  <option value="thisYear">This Year</option>
                  <option value="custom">Custom Date Range</option>
                  <option value="allTime">All Time</option>
                </select>

                {dateFilter === "custom" && (
                  <div className="report-custom-date-range">

                    <input
                      type="date"
                      value={customStartDate}
                      max={customEndDate || undefined}
                      onChange={(event) =>
                        setCustomStartDate(event.target.value)
                      }
                    />

                    <span>to</span>

                    <input
                      type="date"
                      value={customEndDate}
                      min={customStartDate || undefined}
                      onChange={(event) =>
                        setCustomEndDate(event.target.value)
                      }
                    />

                  </div>
                )}

              </div> */}

              <div className="income-expense-summary">

                <div className="income-expense-card income-card">
                  <span>Total Income</span>
                  <h2>
                    {formatCurrency(totalIncome)}
                  </h2>
                </div>

                <div className="income-expense-card expense-card">
                  <span>Total Expense</span>
                  <h2>
                    {formatCurrency(totalExpense)}
                  </h2>
                </div>

                <div className="income-expense-card balance-card">
                  <span>Net Balance</span>
                  <h2>
                    {formatCurrency(netBalance)}
                  </h2>
                </div>

              </div>

              <div className="income-expense-chart-card">

    <div className="income-expense-chart-header">
        <div>
            <h3>Income vs Expense</h3>
            <p>Financial comparison for selected period</p>
        </div>
    </div>

    <div className="income-expense-chart">

        <ResponsiveContainer width="100%" height="100%">

            <BarChart
                data={incomeExpenseChartData}
                margin={{
                    top: 20,
                    right: 20,
                    left: 10,
                    bottom: 10,
                }}
            >

                <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                />

                <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748b", fontSize: 13 }}
                />

                <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748b", fontSize: 12 }}
                    tickFormatter={(value: number) =>
                        `₹${value.toLocaleString("en-IN")}`
                    }
                />

                <Tooltip
                    formatter={(value) => [
                        formatCurrency(Number(value)),
                        "Amount",
                    ]}
                    contentStyle={{
                        borderRadius: "8px",
                        border: "1px solid #e2e8f0",
                    }}
                />

                <Bar
                    dataKey="amount"
                    name="Amount"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={90}
                >
                    {incomeExpenseChartData.map((entry) => (
                        <Cell
                            key={entry.name}
                            fill={entry.fill}
                        />
                    ))}
                </Bar>

            </BarChart>

        </ResponsiveContainer>

    </div>

</div>

              {filteredTransactions.length === 0 && (
                <div className="report-empty-state">
                  No transactions available for this cash book.
                </div>
              )}
            </>
          )}

        </div>
      );
    }

    if (selectedReport === "memberWise") {
        return (
            <div className="member-wise-report">

                {loadingTransactions ? (
                    <p>Loading report...</p>
                ) : transactionError ? (
                    <p className="report-error">
                        {transactionError}
                    </p>
                ) : memberWiseData.length === 0 ? (
                    <div className="report-empty-state">
                        No transactions available for the selected date range.
                    </div>
                ) : (
                    <>
                        <div className="member-wise-summary">
                            <div className="member-wise-summary-card">
                                <span>Total Members</span>
                                <h2>{memberWiseData.length}</h2>
                            </div>

                            <div className="member-wise-summary-card">
                                <span>Total Income</span>
                                <h2>{formatCurrency(
                                    memberWiseData.reduce(
                                        (total, member) => total + member.income,
                                        0
                                    )
                                )}</h2>
                            </div>

                            <div className="member-wise-summary-card">
                                <span>Total Expense</span>
                                <h2>{formatCurrency(
                                    memberWiseData.reduce(
                                        (total, member) => total + member.expense,
                                        0
                                    )
                                )}</h2>
                            </div>
                        </div>

                        <div className="member-wise-chart-card">
                            <div className="member-wise-chart-header">
                                <h3>Member-wise Income vs Expense</h3>
                                <p>
                                    Compare financial contributions by member.
                                </p>
                            </div>

                            <div className="member-wise-chart">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={memberWiseData}
                                        margin={{
                                            top: 15,
                                            right: 15,
                                            left: 10,
                                            bottom: 10,
                                        }}
                                    >
                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            vertical={false}
                                            stroke="#e2e8f0"
                                        />

                                        <XAxis
                                            dataKey="member"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{
                                                fill: "#64748b",
                                                fontSize: 12,
                                            }}
                                        />

                                        <YAxis
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{
                                                fill: "#64748b",
                                                fontSize: 12,
                                            }}
                                            tickFormatter={(value: number) =>
                                                `₹${value.toLocaleString("en-IN")}`
                                            }
                                        />

                                        <Tooltip
                                            formatter={(value, name) => [
                                                formatCurrency(Number(value)),
                                                name === "income" ? "Income" : "Expense",
                                            ]}
                                            contentStyle={{
                                                borderRadius: "8px",
                                                border: "1px solid #e2e8f0",
                                            }}
                                        />

                                        <Legend
                                            verticalAlign="top"
                                            height={36}
                                        />

                                        <Bar
                                            dataKey="income"
                                            name="Income"
                                            fill="#16a34a"
                                            radius={[5, 5, 0, 0]}
                                            maxBarSize={35}
                                        />

                                        <Bar
                                            dataKey="expense"
                                            name="Expense"
                                            fill="#dc2626"
                                            radius={[5, 5, 0, 0]}
                                            maxBarSize={35}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="member-wise-table-card">
                            <div className="member-wise-table-header">
                                <h3>Member-wise Summary</h3>
                            </div>

                            <div className="member-wise-table-wrapper">
                                <table className="member-wise-table">
                                    <thead>
                                        <tr>
                                            <th>Member</th>
                                            <th>Transactions</th>
                                            <th>Income</th>
                                            <th>Expense</th>
                                            <th>Net Balance</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {memberWiseData.map((member) => (
                                            <tr key={member.member}>
                                                <td>{member.member}</td>
                                                <td>{member.transactionCount}</td>
                                                <td className="member-income">
                                                    {formatCurrency(member.income)}
                                                </td>
                                                <td className="member-expense">
                                                    {formatCurrency(member.expense)}
                                                </td>
                                                <td className={
                                                    member.netBalance >= 0
                                                        ? "member-income"
                                                        : "member-expense"
                                                }>
                                                    {formatCurrency(member.netBalance)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}
            </div>
        );
    }

    if (selectedReport === "categoryWise") {
        return (
            <div className="category-wise-report">

                {loadingTransactions ? (
                    <p>Loading report...</p>
                ) : transactionError ? (
                    <p className="report-error">
                        {transactionError}
                    </p>
                ) : categoryWiseData.length === 0 ? (
                    <div className="report-empty-state">
                        No expense transactions available for the selected date range.
                    </div>
                ) : (
                    <>
                        <div className="category-wise-summary">
                            <div className="category-wise-summary-card">
                                <span>Total Expense</span>
                                <h2>{formatCurrency(totalCategoryExpense)}</h2>
                            </div>

                            <div className="category-wise-summary-card">
                                <span>Expense Categories</span>
                                <h2>{categoryWiseData.length}</h2>
                            </div>

                            <div className="category-wise-summary-card">
                                <span>Expense Transactions</span>
                                <h2>{totalExpenseTransactions}</h2>
                            </div>
                        </div>

                        <div className="category-wise-chart-card">
                            <div className="category-wise-chart-header">
                                <h3>Expenses by Category</h3>
                                <p>
                                    Compare spending across expense categories.
                                </p>
                            </div>

                            <div className="category-wise-chart">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={categoryWiseData}
                                        layout="vertical"
                                        margin={{
                                            top: 5,
                                            right: 25,
                                            left: 20,
                                            bottom: 5,
                                        }}
                                    >
                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            horizontal={false}
                                            stroke="#e2e8f0"
                                        />

                                        <XAxis
                                            type="number"
                                            axisLine={false}
                                            tickLine={false}
                                            tick={{
                                                fill: "#64748b",
                                                fontSize: 12,
                                            }}
                                            tickFormatter={(value: number) =>
                                                `₹${value.toLocaleString("en-IN")}`
                                            }
                                        />

                                        <YAxis
                                            type="category"
                                            dataKey="category"
                                            axisLine={false}
                                            tickLine={false}
                                            width={110}
                                            tick={{
                                                fill: "#64748b",
                                                fontSize: 12,
                                            }}
                                        />

                                        <Tooltip
                                            formatter={(value) => [
                                                formatCurrency(Number(value)),
                                                "Expense",
                                            ]}
                                            contentStyle={{
                                                borderRadius: "8px",
                                                border: "1px solid #e2e8f0",
                                            }}
                                        />

                                        <Bar
                                            dataKey="amount"
                                            name="Expense"
                                            radius={[0, 5, 5, 0]}
                                            maxBarSize={28}
                                        >
                                            {categoryWiseData.map((category, index) => (
                                                <Cell
                                                    key={category.category}
                                                    fill={[
                                                        "#f97316",
                                                        "#3b82f6",
                                                        "#8b5cf6",
                                                        "#14b8a6",
                                                        "#eab308",
                                                        "#ec4899",
                                                    ][index % 6]}
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        <div className="category-wise-table-card">
                            <div className="category-wise-table-header">
                                <h3>Category-wise Expense Summary</h3>
                            </div>

                            <div className="category-wise-table-wrapper">
                                <table className="category-wise-table">
                                    <thead>
                                        <tr>
                                            <th>Category</th>
                                            <th>Transactions</th>
                                            <th>Total Expense</th>
                                            <th>Percentage</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {categoryWiseData.map((category) => (
                                            <tr key={category.category}>
                                                <td>{category.category}</td>
                                                <td>{category.transactionCount}</td>
                                                <td className="category-expense">
                                                    {formatCurrency(category.amount)}
                                                </td>
                                                <td>
                                                    {category.percentage.toFixed(1)}%
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>

                                    <tfoot>
                                        <tr>
                                            <td><strong>Total</strong></td>
                                            <td>
                                                <strong>{totalExpenseTransactions}</strong>
                                            </td>
                                            <td className="category-expense">
                                                <strong>
                                                    {formatCurrency(totalCategoryExpense)}
                                                </strong>
                                            </td>
                                            <td><strong>100%</strong></td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                    </>
                )}
            </div>
        );
    }


if (selectedReport === "transactionDetails") {
    return (
        <div className="detailed-transaction-report">

            {loadingTransactions ? (
                <p>Loading report...</p>
            ) : transactionError ? (
                <p className="report-error">
                    {transactionError}
                </p>
            ) : (
                <>
                    <div className="detailed-transaction-summary">
                        <div className="detailed-summary-card">
                            <span>Total Transactions</span>
                            <h2>{detailedReportTransactions.length}</h2>
                        </div>

                        <div className="detailed-summary-card">
                            <span>Total Income</span>
                            <h2 className="member-income">
                                {formatCurrency(detailedTotalIncome)}
                            </h2>
                        </div>

                        <div className="detailed-summary-card">
                            <span>Total Expense</span>
                            <h2 className="member-expense">
                                {formatCurrency(detailedTotalExpense)}
                            </h2>
                        </div>
                    </div>

                    <div className="detailed-transaction-table-card">

                        <div className="detailed-transaction-toolbar">
                            <div>
                                <h3>Transaction Details</h3>
                                <p>
                                    Review individual cash-book transactions.
                                </p>
                            </div>

                            <div className="detailed-transaction-filters">
                                <input
                                    type="search"
                                    placeholder="Search transactions..."
                                    value={transactionSearch}
                                    onChange={(event) =>
                                        setTransactionSearch(event.target.value)
                                    }
                                />

                                <select
                                    value={transactionTypeFilter}
                                    onChange={(event) =>
                                        setTransactionTypeFilter(
                                            event.target.value as
                                                "all" | "cash_in" | "cash_out"
                                        )
                                    }
                                >
                                    <option value="all">All Transactions</option>
                                    <option value="cash_in">Cash In</option>
                                    <option value="cash_out">Cash Out</option>
                                </select>
                            </div>
                        </div>

                        {detailedReportTransactions.length === 0 ? (
                            <div className="report-empty-state">
                                No transactions found for the selected filters.
                            </div>
                        ) : (
                            <div className="detailed-transaction-table-wrapper">
                                <table className="detailed-transaction-table">
                                    <thead>
                                        <tr>
                                            <th>Date</th>
                                            <th>Type</th>
                                            <th>Category</th>
                                            <th>Member</th>
                                            <th>Payment Mode</th>
                                            <th>Notes</th>
                                            <th>Amount</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {detailedReportTransactions.map(
                                            (transaction) => (
                                                <tr key={transaction.id}>
                                                    <td>
                                                        {new Date(
                                                            transaction.transaction_at
                                                        ).toLocaleDateString("en-IN", {
                                                            day: "2-digit",
                                                            month: "short",
                                                            year: "numeric",
                                                        })}
                                                    </td>

                                                    <td>
                                                        <span
                                                            className={
                                                                transaction.entry_type === "cash_in"
                                                                    ? "detailed-type-badge detailed-type-badge--income"
                                                                    : "detailed-type-badge detailed-type-badge--expense"
                                                            }
                                                        >
                                                            {transaction.entry_type === "cash_in"
                                                                ? "Cash In"
                                                                : "Cash Out"}
                                                        </span>
                                                    </td>

                                                    <td>
                                                        {transaction.category_name || "—"}
                                                    </td>

                                                    <td>
                                                        {transaction.member_name || "—"}
                                                    </td>

                                                    <td>
                                                        {transaction.payment_mode_name || "—"}
                                                    </td>

                                                    <td className="detailed-notes-cell">
                                                        {transaction.notes || "—"}
                                                    </td>

                                                    <td
                                                        className={
                                                            transaction.entry_type === "cash_in"
                                                                ? "member-income"
                                                                : "member-expense"
                                                        }
                                                    >
                                                        {transaction.entry_type === "cash_in"
                                                            ? "+"
                                                            : "−"}
                                                        {formatCurrency(transaction.amount)}
                                                    </td>
                                                </tr>
                                            )
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}


    if(selectedReport === "monthlyTrends") {
      return (
        <div className="monthly-trend-chart-card">

    <div className="monthly-trend-chart-header">
        <div>
            <h3>Monthly Income vs Expense Trend</h3>
            <p>
                Track your monthly financial activity
                for the selected period.
            </p>
        </div>
    </div>

    {monthlyTrendData.length === 0 ? (
        <div className="report-empty-state">
            No monthly trend data available for the
            selected date range.
        </div>
    ) : (
        <div className="monthly-trend-chart">

            <ResponsiveContainer width="100%" height="100%">

                <BarChart
                    data={monthlyTrendData}
                    margin={{
                        top: 15,
                        right: 15,
                        left: 10,
                        bottom: 10,
                    }}
                >

                    <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#e2e8f0"
                    />

                    <XAxis
                        dataKey="month"
                        axisLine={false}
                        tickLine={false}
                        tick={{
                            fill: "#64748b",
                            fontSize: 12,
                        }}
                    />

                    <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{
                            fill: "#64748b",
                            fontSize: 12,
                        }}
                        tickFormatter={(value: number) =>
                            `₹${value.toLocaleString("en-IN")}`
                        }
                    />

                    <Tooltip
                        formatter={(value, name) => [
                            formatCurrency(Number(value)),
                            name === "income"
                                ? "Income"
                                : "Expense",
                        ]}
                        contentStyle={{
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                        }}
                    />

                    <Legend
                        verticalAlign="top"
                        height={36}
                    />

                    <Bar
                        dataKey="income"
                        name="Income"
                        fill="#16a34a"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={35}
                    />

                    <Bar
                        dataKey="expense"
                        name="Expense"
                        fill="#dc2626"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={35}
                    />

                </BarChart>

            </ResponsiveContainer>

        </div>
    )}

</div>
      )
    }

    return (
      <div className="report-placeholder">
        <div className="report-placeholder-icon">
          {activeReport.icon}
        </div>

        <h2>{activeReport.title}</h2>

        <p>{activeReport.description}</p>

        <p className="report-coming-soon">
          Report implementation will be added in the
          next development step.
        </p>
      </div>
    );
  }

  return (
    <div className="reports-page">
      {!selectedReport ? (
        <>
          <div className="reports-page-header">
            <div>
              <h1>Reports</h1>
              <p>
                Analyse your cash book transactions
                and financial activities.
              </p>
            </div>
          </div>

          <div className="reports-grid">
            {reportCards.map((report) => (
              <button
                key={report.id}
                type="button"
                className="report-card"
                onClick={() =>
                  setSelectedReport(report.id)
                }
              >
                <div
                  className={`report-card-icon report-card-icon--${report.color}`}
                >
                  {report.icon}
                </div>

                <div className="report-card-content">
                  <h3>{report.title}</h3>
                  <p>{report.description}</p>
                </div>

                <div className="report-card-footer">
                  <span>View Report</span>
                  <span aria-hidden="true">→</span>
                </div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="report-detail-page">
          <button
            type="button"
            className="report-back-button"
            onClick={() => setSelectedReport(null)}
          >
            ← Back to Reports
          </button>

          
<div className="report-detail-header">
    <div className="report-detail-heading">
        <h1>{activeReport?.title}</h1>
        <p>{activeReport?.description}</p>
    </div>

    <div className="report-date-filters">

        <select
            value={dateFilter}
            onChange={(event) =>
                setDateFilter(
                    event.target.value as ReportDateFilter
                )
            }
        >
            <option value="thisMonth">This Month</option>
            <option value="lastMonth">Last Month</option>
            <option value="last3Months">Last 3 Months</option>
            <option value="thisYear">This Year</option>
            <option value="custom">Custom Date Range</option>
            <option value="allTime">All Time</option>
        </select>

        {dateFilter === "custom" && (
            <div className="report-custom-date-range">

                <input
                    type="date"
                    value={customStartDate}
                    max={customEndDate || undefined}
                    onChange={(event) =>
                        setCustomStartDate(event.target.value)
                    }
                />

                <span>to</span>

                <input
                    type="date"
                    value={customEndDate}
                    min={customStartDate || undefined}
                    onChange={(event) =>
                        setCustomEndDate(event.target.value)
                    }
                />

            </div>
        )}

    </div>
</div>


          {renderReportContent()}
        </div>
      )}
    </div>
  );
}

export default ReportsPage;
