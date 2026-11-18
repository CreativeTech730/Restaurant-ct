
import { Fragment, useEffect, useMemo, useState } from "react";
import api from "../../services/api";

const categories = [
  { label: "All", value: "ALL" },
  { label: "Sales", value: "SALES" },
  { label: "Purchase", value: "PURCHASE" },
  { label: "Expense", value: "EXPENSE" },
  { label: "Other Income", value: "OTHER_INCOME" },
];

const formatMoney = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? String(value).slice(0, 10)
    : date.toLocaleDateString("en-IN");
};

const escapeHtml = (value) =>
  String(value ?? "-").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);

const recordKey = (record) =>
  `${record.category}-${record.record_id}`;

const getItemNames = (record) => {
  if (!Array.isArray(record.items) || !record.items.length) {
    return [];
  }

  return record.items
    .map((item) => item.item_name)
    .filter(Boolean);
};

export default function InvoiceTransactions({
  branchId,
  restaurantId,
}) {
  const [category, setCategory] = useState("ALL");
  const [records, setRecords] = useState([]);
  const [selected, setSelected] = useState([]);
  const [expandedRecords, setExpandedRecords] = useState([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!branchId || !restaurantId) {
      setRecords([]);
      setSelected([]);
      setExpandedRecords([]);
      return undefined;
    }

    let cancelled = false;

    const loadRecords = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await api.get(
          `/finance/branches/${branchId}/invoice-transactions`,
          {
            params: {
              category,
              limit: 200,
            },
            headers: {
              "x-restaurant-id": restaurantId,
            },
          }
        );

        if (!cancelled) {
          setRecords(response.data.data || []);
          setSelected([]);
          setExpandedRecords([]);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
              "Unable to load invoices and transactions."
          );

          setRecords([]);
          setSelected([]);
          setExpandedRecords([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadRecords();

    return () => {
      cancelled = true;
    };
  }, [branchId, restaurantId, category]);

  const filteredRecords = useMemo(() => {
    return records.filter((record) => {
      const date = String(
        record.transaction_date || ""
      ).slice(0, 10);

      const status = String(
        record.status || ""
      ).toUpperCase();

      if (fromDate && date < fromDate) return false;
      if (toDate && date > toDate) return false;

      if (
        statusFilter !== "ALL" &&
        status !== statusFilter
      ) {
        return false;
      }

      return true;
    });
  }, [records, fromDate, toDate, statusFilter]);

  const visibleKeys = filteredRecords.map(recordKey);

  const selectedVisibleCount = visibleKeys.filter(
    (key) => selected.includes(key)
  ).length;

  const allVisibleSelected =
    visibleKeys.length > 0 &&
    selectedVisibleCount === visibleKeys.length;

  const someVisibleSelected =
    selectedVisibleCount > 0 &&
    !allVisibleSelected;

  const selectedRecords = filteredRecords.filter(
    (record) => selected.includes(recordKey(record))
  );

  const toggleOne = (key) => {
    setSelected((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    );
  };

  const toggleAllVisible = () => {
    if (allVisibleSelected) {
      setSelected((current) =>
        current.filter((key) => !visibleKeys.includes(key))
      );
    } else {
      setSelected((current) =>
        [...new Set([...current, ...visibleKeys])]
      );
    }
  };

  const toggleExpanded = (key) => {
    setExpandedRecords((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    );
  };

  const createPdfReport = (rows, reportTitle) => {
    if (!rows.length) return;

    const reportWindow = window.open(
      "",
      "_blank",
      "width=1200,height=800"
    );

    if (!reportWindow) {
      setError(
        "Please allow pop-ups to generate the PDF report."
      );
      return;
    }

    const totalAmount = rows.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalPaid = rows.reduce(
      (sum, row) => sum + Number(row.amount_paid || 0),
      0
    );

    const totalBalance = rows.reduce(
      (sum, row) => sum + Number(row.balance_due || 0),
      0
    );

    const generatedAt = new Date().toLocaleString("en-IN");

    const tableRows = rows.map((row) => {
      const itemNames = getItemNames(row).join(", ");

      return `
        <tr>
          <td>${escapeHtml(formatDate(row.transaction_date))}</td>
          <td>${escapeHtml(String(row.category || "").replaceAll("_", " "))}</td>
          <td>${escapeHtml(itemNames || "-")}</td>
          <td>${escapeHtml(row.reference || "-")}</td>
          <td>${escapeHtml(row.party_name || row.description || "-")}</td>
          <td class="number">${escapeHtml(formatMoney(row.amount))}</td>
          <td class="number">${escapeHtml(formatMoney(row.amount_paid))}</td>
          <td class="number">${escapeHtml(formatMoney(row.balance_due))}</td>
          <td>${escapeHtml(row.status || "-")}</td>
        </tr>
      `;
    }).join("");

    reportWindow.document.open();

    reportWindow.document.write(`<!doctype html>
      <html>
      <head>
        <title>${escapeHtml(reportTitle)}</title>
        <meta charset="utf-8" />

        <style>
          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            color: #17212f;
            margin: 28px;
          }

          h1 {
            margin: 0 0 6px;
            font-size: 22px;
          }

          .subtitle {
            color: #64748b;
            margin-bottom: 18px;
            font-size: 12px;
          }

          .meta {
            display: flex;
            justify-content: space-between;
            gap: 12px;
            border: 1px solid #dbe3ea;
            padding: 10px 12px;
            margin-bottom: 16px;
            font-size: 11px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
          }

          th, td {
            border: 1px solid #d8e0e8;
            padding: 8px 6px;
            text-align: left;
            vertical-align: top;
          }

          th {
            background: #f1f5f9;
          }

          .number {
            text-align: right;
            white-space: nowrap;
          }

          tfoot td {
            font-weight: bold;
            background: #f8fafc;
          }

          .summary {
            display: flex;
            gap: 12px;
            margin-top: 16px;
          }

          .summary div {
            flex: 1;
            border: 1px solid #d8e0e8;
            padding: 10px;
            font-size: 11px;
          }

          .summary strong {
            display: block;
            margin-top: 5px;
            font-size: 14px;
          }

          .note {
            margin-top: 20px;
            font-size: 10px;
            color: #64748b;
          }

          @media print {
            body {
              margin: 12mm;
            }
          }
        </style>
      </head>

      <body>
        <h1>Finance Transactions Report</h1>

        <div class="subtitle">
          ${escapeHtml(reportTitle)} · Transaction details for record keeping
        </div>

        <div class="meta">
          <span>Branch ID: ${escapeHtml(branchId)}</span>
          <span>Transactions: ${rows.length}</span>
          <span>Generated: ${escapeHtml(generatedAt)}</span>
        </div>

        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Category</th>
              <th>Item Name</th>
              <th>Reference</th>
              <th>Party / Description</th>
              <th>Total</th>
              <th>Paid</th>
              <th>Balance</th>
              <th>Status</th>
            </tr>
          </thead>

          <tbody>
            ${tableRows}
          </tbody>

          <tfoot>
            <tr>
              <td colspan="5">
                TOTAL (${rows.length} transactions)
              </td>

              <td class="number">
                ${escapeHtml(formatMoney(totalAmount))}
              </td>

              <td class="number">
                ${escapeHtml(formatMoney(totalPaid))}
              </td>

              <td class="number">
                ${escapeHtml(formatMoney(totalBalance))}
              </td>

              <td></td>
            </tr>
          </tfoot>
        </table>

        <div class="summary">
          <div>
            Total transaction amount
            <strong>${escapeHtml(formatMoney(totalAmount))}</strong>
          </div>

          <div>
            Total paid
            <strong>${escapeHtml(formatMoney(totalPaid))}</strong>
          </div>

          <div>
            Total outstanding
            <strong>${escapeHtml(formatMoney(totalBalance))}</strong>
          </div>
        </div>

        <p class="note">
          This report is generated from the transactions currently
          displayed in the Finance module. Keep the corresponding
          invoices, receipts and payment confirmations as supporting
          documents.
        </p>

        <script>
          window.onload = function () {
            window.focus();
            window.print();
          };
        </script>
      </body>
      </html>`);

    reportWindow.document.close();
  };

  const exportSelected = () => {
    createPdfReport(
      selectedRecords,
      "Selected transactions"
    );
  };

  const exportAllFiltered = () => {
    createPdfReport(
      filteredRecords,
      "All filtered transactions"
    );
  };

  return (
    <section className="finance-section">
      <div className="finance-section-header">
        <div>
          <h2>Invoices &amp; Transactions</h2>
          <p>
            Sales, purchases, expenses and other income
          </p>
        </div>

        <div className="invoice-report-actions">
          <button
            type="button"
            className="finance-secondary-button"
            onClick={exportSelected}
            disabled={!selectedRecords.length || loading}
          >
            Export Selected PDF ({selectedRecords.length})
          </button>

          <button
            type="button"
            className="finance-primary-button"
            onClick={exportAllFiltered}
            disabled={!filteredRecords.length || loading}
          >
            Export All PDF
          </button>
        </div>
      </div>

      <div className="invoice-category-filters">
        {categories.map((item) => (
          <button
            key={item.value}
            type="button"
            className={
              category === item.value
                ? "invoice-filter active"
                : "invoice-filter"
            }
            onClick={() => setCategory(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="invoice-extra-filters">
        <label>
          From date
          <input
            type="date"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
          />
        </label>

        <label>
          To date
          <input
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
          />
        </label>

        <label>
          Payment status
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="ALL">All statuses</option>
            <option value="PAID">Paid</option>
            <option value="PARTIAL">Partial</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PENDING">Pending</option>
            <option value="POSTED">Posted</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </label>

        <button
          type="button"
          className="invoice-clear-filters"
          onClick={() => {
            setFromDate("");
            setToDate("");
            setStatusFilter("ALL");
            setSelected([]);
          }}
        >
          Clear filters
        </button>
      </div>

      <div className="invoice-selection-summary">
        <span>
          {selectedRecords.length} selected · {filteredRecords.length} displayed
        </span>

        <button
          type="button"
          onClick={() => setSelected([])}
          disabled={!selected.length}
        >
          Clear selection
        </button>
      </div>

      {error && (
        <div className="finance-error">
          {error}
        </div>
      )}

      {loading ? (
        <div className="finance-loading">
          Loading invoices and transactions...
        </div>
      ) : (
        <div className="finance-table-wrapper">
          <table className="finance-table invoice-transactions-table">
            <thead>
              <tr>
                <th className="invoice-checkbox-cell">
                  <input
                    type="checkbox"
                    aria-label="Select all displayed transactions"
                    checked={allVisibleSelected}
                    ref={(element) => {
                      if (element) {
                        element.indeterminate = someVisibleSelected;
                      }
                    }}
                    onChange={toggleAllVisible}
                  />
                </th>

                <th>Date</th>
                <th>Category</th>
                <th>Item Name</th>
                <th>Reference</th>
                <th>Party / Description</th>
                <th>Total Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.map((record) => {
                const key = recordKey(record);
                const items = Array.isArray(record.items)
                  ? record.items
                  : [];

                const itemNames = getItemNames(record);

                const isExpanded =
                  expandedRecords.includes(key);

                return (
                  <Fragment key={key}>
                    <tr
                      className={
                        selected.includes(key)
                          ? "invoice-row-selected"
                          : ""
                      }
                    >
                      <td className="invoice-checkbox-cell">
                        <input
                          type="checkbox"
                          aria-label={`Select transaction ${
                            record.reference || record.record_id
                          }`}
                          checked={selected.includes(key)}
                          onChange={() => toggleOne(key)}
                        />
                      </td>

                      <td>
                        {formatDate(record.transaction_date)}
                      </td>

                      <td>
                        {String(record.category || "").replaceAll("_", " ")}
                      </td>

                      <td className="invoice-item-name-cell">
                        {itemNames.length
                          ? itemNames.join(", ")
                          : "-"}
                      </td>

                      <td>
                        {record.reference || "-"}
                      </td>

                      <td>
                        {record.party_name || record.description || "-"}

                        {record.category === "PURCHASE" &&
                          items.length > 0 && (
                            <div>
                              <button
                                type="button"
                                className="invoice-view-items"
                                onClick={() => toggleExpanded(key)}
                              >
                                {isExpanded ? "Hide" : "View"}{" "}
                                {items.length}{" "}
                                {items.length === 1 ? "item" : "items"}{" "}
                                {isExpanded ? "▲" : "▼"}
                              </button>
                            </div>
                          )}
                      </td>

                      <td>
                        {formatMoney(record.amount)}
                      </td>

                      <td>
                        {formatMoney(record.amount_paid)}
                      </td>

                      <td>
                        {formatMoney(record.balance_due)}
                      </td>

                      <td>
                        <span
                          className={`finance-status invoice-status-${String(
                            record.status || ""
                          ).toLowerCase()}`}
                        >
                          {record.status || "-"}
                        </span>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="purchase-detail-row">
                        <td colSpan="10">
                          <div className="purchase-items-panel">
                            <h4 className="purchase-items-heading">
                              Purchased Items
                            </h4>

                            <div className="finance-table-wrapper">
                              <table className="purchase-items-table">
                                <thead>
                                  <tr>
                                    <th>Item Name</th>
                                    <th>Quantity</th>
                                    <th>Unit</th>
                                    <th>Unit Cost</th>
                                    <th>GST</th>
                                    <th>Discount</th>
                                    <th>Tax</th>
                                    <th>Line Total</th>
                                  </tr>
                                </thead>

                                <tbody>
                                  {items.map((item) => (
                                    <tr key={item.id}>
                                      <td>{item.item_name}</td>
                                      <td>{item.quantity}</td>
                                      <td>{item.unit || "-"}</td>
                                      <td>{formatMoney(item.unit_cost)}</td>
                                      <td>
                                        {Number(item.gst_rate || 0)}%
                                      </td>
                                      <td>
                                        {formatMoney(item.discount_amount)}
                                      </td>
                                      <td>
                                        {formatMoney(item.tax_amount)}
                                      </td>
                                      <td>
                                        {formatMoney(item.line_total)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}

              {!filteredRecords.length && (
                <tr>
                  <td colSpan="10" className="finance-empty">
                    No records found for these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
