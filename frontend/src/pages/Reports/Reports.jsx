
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  RefreshCw,
  TrendingUp,
  ShoppingBag,
  IndianRupee,
  Receipt,
  AlertCircle,
  BarChart3,
  Wallet,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import api from "../../services/api";
import "./Reports.css";

const today = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const firstDayOfMonth = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-01`;
};

const currency = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatReportDate = (value) => {
  if (!value) return "-";

  // MySQL DATE values may arrive as UTC timestamps.
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(date);
};

const formatShortDate = (value) => {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
};

const COLORS = ["#15965b", "#3b82f6", "#f59e0b", "#8b5cf6", "#ec4899", "#64748b"];

function Reports() {
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [from, setFrom] = useState(firstDayOfMonth);
  const [to, setTo] = useState(today);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [branchLoading, setBranchLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBranches = useCallback(async () => {
    try {
      setBranchLoading(true);
      const response = await api.get("/branches");
      setBranches(
        (response.data.branches || []).filter(
          (branch) => Boolean(Number(branch.is_active))
        )
      );
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load branches.");
    } finally {
      setBranchLoading(false);
    }
  }, []);

  const loadReport = useCallback(async () => {
    if (!from || !to) {
      setError("Please select both report dates.");
      return;
    }

    if (from > to) {
      setError("The start date cannot be after the end date.");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const params = { from, to };
      if (branchId) params.branchId = branchId;

      const response = await api.get("/reports/sales", { params });
      setReport(response.data);
    } catch (err) {
      setReport(null);
      setError(
        err.response?.data?.message || "Unable to load sales report."
      );
    } finally {
      setLoading(false);
    }
  }, [from, to, branchId]);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const summary = report?.summary || {};

  const dailyData = useMemo(
    () =>
      (report?.dailySales || []).map((item) => ({
        ...item,
        dateLabel: formatShortDate(item.sales_date),
        salesValue: Number(item.total_sales || 0),
        orderCount: Number(item.total_orders || 0),
      })),
    [report]
  );

  const orderTypeData = useMemo(
    () =>
      (report?.orderTypes || []).map((item) => ({
        name: String(item.order_type || "Other").replaceAll("_", " "),
        value: Number(item.total_sales || 0),
        orders: Number(item.total_orders || 0),
      })),
    [report]
  );

  const paymentData = useMemo(
    () =>
      (report?.paymentMethods || []).map((item) => ({
        name: String(item.payment_method || "Other").replaceAll("_", " "),
        value: Number(item.total_amount || 0),
        count: Number(item.payment_count || 0),
      })),
    [report]
  );

  const selectedBranchName =
    branches.find((branch) => String(branch.id) === String(branchId))
      ?.branch_name || "All branches";

  return (
    <div className="reports-page">
      <div className="reports-heading">
        <div>
          <span className="reports-eyebrow">BUSINESS INSIGHTS</span>
          <h1>Sales Reports</h1>
          <p>Track your restaurant sales, orders and payment performance.</p>
        </div>

        <button
          className="reports-refresh-btn"
          onClick={loadReport}
          disabled={loading}
        >
          <RefreshCw size={17} className={loading ? "reports-spin" : ""} />
          Refresh
        </button>
      </div>

      <div className="reports-filter-panel">
        <div className="reports-filter-title">
          <CalendarDays size={19} />
          <div>
            <strong>Report filters</strong>
            <span>Choose a date range and restaurant branch.</span>
          </div>
        </div>

        <div className="reports-filter-controls">
          <label>
            <span>From date</span>
            <input
              type="date"
              value={from}
              max={to || today()}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>

          <label>
            <span>To date</span>
            <input
              type="date"
              value={to}
              min={from}
              max={today()}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>

          <label>
            <span>Branch</span>
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              disabled={branchLoading}
            >
              <option value="">All branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.branch_name}
                </option>
              ))}
            </select>
          </label>

          <button
            className="reports-apply-btn"
            onClick={loadReport}
            disabled={loading || branchLoading}
          >
            Apply filters
          </button>
        </div>
      </div>

      {error && (
        <div className="reports-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="reports-loading">
          <RefreshCw size={28} className="reports-spin" />
          <p>Loading sales report...</p>
        </div>
      ) : report ? (
        <>
          <div className="reports-period-label">
            Showing sales from <strong>{formatReportDate(from)}</strong> to{" "}
            <strong>{formatReportDate(to)}</strong>
            <span>{selectedBranchName}</span>
          </div>

          <div className="reports-summary-grid">
            <div className="reports-summary-card">
              <div className="reports-card-icon green">
                <IndianRupee size={21} />
              </div>
              <div>
                <span>Total sales</span>
                <strong>{currency(summary.total_sales)}</strong>
                <small>Completed order value</small>
              </div>
            </div>

            <div className="reports-summary-card">
              <div className="reports-card-icon blue">
                <ShoppingBag size={21} />
              </div>
              <div>
                <span>Total orders</span>
                <strong>{Number(summary.total_orders || 0)}</strong>
                <small>Completed orders</small>
              </div>
            </div>

            <div className="reports-summary-card">
              <div className="reports-card-icon purple">
                <TrendingUp size={21} />
              </div>
              <div>
                <span>Average order value</span>
                <strong>{currency(summary.average_order_value)}</strong>
                <small>Sales per completed order</small>
              </div>
            </div>

            <div className="reports-summary-card">
              <div className="reports-card-icon orange">
                <Receipt size={21} />
              </div>
              <div>
                <span>Total tax</span>
                <strong>{currency(summary.total_tax)}</strong>
                <small>Tax collected on sales</small>
              </div>
            </div>
          </div>

          <div className="reports-summary-secondary">
            <div>
              <span>Subtotal</span>
              <strong>{currency(summary.subtotal)}</strong>
            </div>
            <div>
              <span>Total discount</span>
              <strong>{currency(summary.total_discount)}</strong>
            </div>
            <div>
              <span>Tax amount</span>
              <strong>{currency(summary.total_tax)}</strong>
            </div>
            <div>
              <span>Net sales</span>
              <strong>{currency(summary.total_sales)}</strong>
            </div>
          </div>

          <div className="reports-chart-grid">
            <section className="reports-panel reports-sales-chart">
              <div className="reports-panel-heading">
                <div>
                  <h2>Daily sales trend</h2>
                  <p>Sales value by completed order date</p>
                </div>
                <span className="reports-panel-icon">
                  <BarChart3 size={19} />
                </span>
              </div>

              {dailyData.length === 0 ? (
                <div className="reports-empty">No sales data for this period.</div>
              ) : (
                <div className="reports-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={dailyData}
                      margin={{ top: 12, right: 12, left: 4, bottom: 4 }}
                    >
                      <defs>
                        <linearGradient
                          id="salesGradient"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor="#15965b" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#15965b" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="dateLabel" tick={{ fontSize: 12 }} />
                      <YAxis
                        tick={{ fontSize: 12 }}
                        tickFormatter={(value) => `₹${value}`}
                        width={75}
                      />
                      <Tooltip
                        formatter={(value) => [currency(value), "Sales"]}
                        labelFormatter={(label) => `Date: ${label}`}
                      />
                      <Area
                        type="monotone"
                        dataKey="salesValue"
                        stroke="#15965b"
                        strokeWidth={3}
                        fill="url(#salesGradient)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="reports-panel">
              <div className="reports-panel-heading">
                <div>
                  <h2>Sales by order type</h2>
                  <p>Distribution of completed sales</p>
                </div>
                <span className="reports-panel-icon">
                  <ShoppingBag size={19} />
                </span>
              </div>

              {orderTypeData.length === 0 ? (
                <div className="reports-empty">No order type data available.</div>
              ) : (
                <>
                  <div className="reports-donut">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={orderTypeData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={62}
                          outerRadius={95}
                          paddingAngle={4}
                        >
                          {orderTypeData.map((entry, index) => (
                            <Cell
                              key={entry.name}
                              fill={COLORS[index % COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => currency(value)} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="reports-breakdown-list">
                    {orderTypeData.map((item, index) => (
                      <div key={item.name}>
                        <span>
                          <i style={{ background: COLORS[index % COLORS.length] }} />
                          {item.name}
                        </span>
                        <strong>{currency(item.value)}</strong>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>

          <section className="reports-panel reports-payment-panel">
            <div className="reports-panel-heading">
              <div>
                <h2>Payment method breakdown</h2>
                <p>Successful payments recorded during the selected period</p>
              </div>
              <span className="reports-panel-icon">
                <Wallet size={19} />
              </span>
            </div>

            {paymentData.length === 0 ? (
              <div className="reports-empty">No successful payments found.</div>
            ) : (
              <div className="reports-payment-grid">
                {paymentData.map((item, index) => (
                  <div className="reports-payment-card" key={item.name}>
                    <span>
                      <i style={{ background: COLORS[index % COLORS.length] }} />
                      {item.name}
                    </span>
                    <strong>{currency(item.value)}</strong>
                    <small>{item.count} payment(s)</small>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="reports-panel reports-table-panel">
            <div className="reports-panel-heading">
              <div>
                <h2>Daily sales details</h2>
                <p>Completed orders grouped by date</p>
              </div>
              <span className="reports-table-count">
                {dailyData.length} day(s)
              </span>
            </div>

            {dailyData.length === 0 ? (
              <div className="reports-empty">No daily sales records found.</div>
            ) : (
              <div className="reports-table-scroll">
                <table className="reports-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Completed orders</th>
                      <th>Total sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dailyData.map((item, index) => (
                      <tr key={`${item.sales_date}-${index}`}>
                        <td>{formatReportDate(item.sales_date)}</td>
                        <td>{item.orderCount}</td>
                        <td className="reports-money">{currency(item.salesValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>Total</td>
                      <td>{Number(summary.total_orders || 0)}</td>
                      <td className="reports-money">
                        {currency(summary.total_sales)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="reports-empty reports-main-empty">
          No report data is available.
        </div>
      )}
    </div>
  );
}

export default Reports;
