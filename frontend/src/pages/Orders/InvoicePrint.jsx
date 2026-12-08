
import api from "../../services/api";
import { Printer, X } from "lucide-react";

const formatCurrency = (amount, currency = "INR") => {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      minimumFractionDigits: 2,
    }).format(Number(amount) || 0);
  } catch {
    return `₹${(Number(amount) || 0).toFixed(2)}`;
  }
};

// SQL Server local datetime aliases are returned as plain text
// (for example: "2026-12-08 11:55:34"). Format these directly so
// JavaScript does not treat them as UTC and shift the displayed time.
const formatDate = (value) => {
  if (!value) return "—";

  const rawValue = String(value).trim();
  const sqlLocalMatch = rawValue.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/,
  );

  if (sqlLocalMatch) {
    const [, year, month, day, hour, minute] = sqlLocalMatch;
    const hourNumber = Number(hour);
    const displayHour = String(hourNumber % 12 || 12).padStart(2, "0");
    const period = hourNumber >= 12 ? "PM" : "AM";

    return `${day}/${month}/${year}, ${displayHour}:${minute} ${period}`;
  }

  // Keep support for timestamps that explicitly include a timezone.
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      });
};

const showSetting = (value) =>
  value === true || value === 1 || value === "1";

export default function InvoicePrint({ invoice, onClose }) {
  if (!invoice) return null;

  const currency = invoice.currency_code || "INR";

  const restaurantName =
    invoice.display_name || invoice.legal_name || "Restaurant";

  // Convert the stored logo path into a full backend URL
  const logoUrl = invoice.logo_path
    ? new URL(invoice.logo_path, api.defaults.baseURL).href
    : "";

  const restaurantAddress = [
    invoice.address_line1,
    invoice.address_line2,
    invoice.restaurant_city,
    invoice.restaurant_state,
    invoice.restaurant_postal_code,
  ]
    .filter(Boolean)
    .join(", ");

  const branchAddress = [
    invoice.branch_address,
    invoice.branch_city,
    invoice.branch_state,
    invoice.branch_postal_code,
  ]
    .filter(Boolean)
    .join(", ");

  const items = invoice.items || [];
  const payments = invoice.payments || [];

  const showBank = showSetting(invoice.show_bank_details_on_invoice);

  const showUpi =
    showSetting(invoice.show_upi_qr_on_invoice) &&
    showSetting(invoice.upi_enabled);

  const paidAmount = Number(invoice.amount_paid || 0);
  const balanceDue = Number(invoice.balance_due || 0);

  const printInvoice = () => {
    window.print();
  };

  return (
    <div className="invoice-overlay">
      <div className="invoice-window">
        <div className="invoice-toolbar">
          <div>
            <strong>Invoice Preview</strong>
            <span>Review your bill before printing</span>
          </div>

          <div className="invoice-toolbar-actions">
            <button
              type="button"
              className="invoice-print-btn"
              onClick={printInvoice}
            >
              <Printer size={17} />
              Print / Save PDF
            </button>

            <button
              type="button"
              className="invoice-close-btn"
              onClick={onClose}
              aria-label="Close invoice"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="invoice-paper" id="printable-invoice">
          <header className="invoice-business-header">
            <div className="invoice-brand">
              {logoUrl && (
                <img
                  src={logoUrl}
                  alt={`${restaurantName} logo`}
                  className="invoice-logo"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />
              )}

              <div>
                <h1>{restaurantName}</h1>

                {invoice.legal_name &&
                  invoice.legal_name !== restaurantName && (
                    <p>{invoice.legal_name}</p>
                  )}

                {restaurantAddress && <p>{restaurantAddress}</p>}

                {invoice.restaurant_phone && (
                  <p>Phone: {invoice.restaurant_phone}</p>
                )}

                {invoice.restaurant_email && (
                  <p>Email: {invoice.restaurant_email}</p>
                )}

                {invoice.website && <p>{invoice.website}</p>}

                {invoice.gstin && (
                  <p>
                    <strong>GSTIN:</strong> {invoice.gstin}
                  </p>
                )}
              </div>
            </div>

            <div className="invoice-heading">
              <h2>TAX INVOICE</h2>

              <p>
                <strong>Invoice No:</strong>{" "}
                {invoice.display_number || invoice.order_number}
              </p>

              <p>
                <strong>Date:</strong>{" "}
                {formatDate(
                  invoice.placed_at_local ||
                    invoice.created_at_local ||
                    invoice.placed_at ||
                    invoice.created_at,
                )}
              </p>

              <p>
                <strong>Order Type:</strong>{" "}
                {String(invoice.order_type || "").replaceAll("_", " ")}
              </p>

              {invoice.table_number && (
                <p>
                  <strong>Table:</strong> {invoice.table_number}
                </p>
              )}
            </div>
          </header>

          <div className="invoice-divider" />

          <section className="invoice-parties">
            <div>
              <h3>BILL TO</h3>
              <p>{invoice.customer_name || "Walk-in Customer"}</p>
              <p>{invoice.customer_phone || "—"}</p>

              {invoice.delivery_address && (
                <p>{invoice.delivery_address}</p>
              )}
            </div>

            <div>
              <h3>BRANCH DETAILS</h3>
              <p>{invoice.branch_name || "Main Branch"}</p>

              {invoice.branch_code && (
                <p>Code: {invoice.branch_code}</p>
              )}

              {branchAddress && <p>{branchAddress}</p>}

              {invoice.branch_phone && (
                <p>Phone: {invoice.branch_phone}</p>
              )}
            </div>
          </section>

          <section className="invoice-items-section">
            <h3>ITEM DETAILS</h3>

            <div className="invoice-table-wrapper">
              <table className="invoice-items-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Item Description</th>
                    <th>Qty</th>
                    <th>Rate</th>
                    <th>Discount</th>
                    <th>GST %</th>
                    <th>Tax</th>
                    <th className="invoice-text-right">Amount</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item, index) => (
                    <tr key={item.id || index}>
                      <td>{index + 1}</td>

                      <td>
                        <strong>{item.item_name}</strong>

                        {item.item_notes && (
                          <small>{item.item_notes}</small>
                        )}
                      </td>

                      <td>{item.quantity}</td>

                      <td>
                        {formatCurrency(item.unit_price, currency)}
                      </td>

                      <td>
                        {formatCurrency(item.discount_amount, currency)}
                      </td>

                      <td>{Number(item.gst_rate || 0)}%</td>

                      <td>
                        {formatCurrency(item.tax_amount, currency)}
                      </td>

                      <td className="invoice-text-right">
                        <strong>
                          {formatCurrency(item.line_total, currency)}
                        </strong>
                      </td>
                    </tr>
                  ))}

                  {items.length === 0 && (
                    <tr>
                      <td colSpan="8">No order items found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="invoice-bottom">
            <div className="invoice-payment-info">
              <h3>PAYMENT DETAILS</h3>

              {payments.length === 0 ? (
                <p>No payment recorded.</p>
              ) : (
                payments.map((payment) => (
                  <div
                    className="invoice-payment-row"
                    key={payment.id}
                  >
                    <span>
                      {payment.payment_method} · {payment.payment_status}
                    </span>

                    <strong>
                      {formatCurrency(payment.amount, currency)}
                    </strong>
                  </div>
                ))
              )}
            </div>

            <div className="invoice-totals">
              <div>
                <span>Subtotal</span>
                <strong>
                  {formatCurrency(invoice.subtotal, currency)}
                </strong>
              </div>

              <div>
                <span>Discount</span>
                <strong>
                  -{formatCurrency(invoice.discount_amount, currency)}
                </strong>
              </div>

              <div>
                <span>Tax / GST</span>
                <strong>
                  {formatCurrency(invoice.tax_amount, currency)}
                </strong>
              </div>

              {Number(invoice.rounding_adjustment || 0) !== 0 && (
                <div>
                  <span>Rounding Adjustment</span>
                  <strong>
                    {formatCurrency(invoice.rounding_adjustment, currency)}
                  </strong>
                </div>
              )}

              <div className="invoice-grand-total">
                <span>Grand Total</span>
                <strong>
                  {formatCurrency(invoice.grand_total, currency)}
                </strong>
              </div>

              <div>
                <span>Amount Paid</span>
                <strong>
                  {formatCurrency(paidAmount, currency)}
                </strong>
              </div>

              <div className="invoice-balance">
                <span>Balance Due</span>
                <strong>
                  {formatCurrency(balanceDue, currency)}
                </strong>
              </div>
            </div>
          </section>

          {(showBank || showUpi) && (
            <section className="invoice-bank-section">
              <h3>PAYMENT INFORMATION</h3>

              {showBank && (
                <div className="invoice-bank-details">
                  <strong>Bank Details</strong>

                  {invoice.bank_account_holder && (
                    <p>
                      Account Holder: {invoice.bank_account_holder}
                    </p>
                  )}

                  {invoice.bank_name && (
                    <p>Bank: {invoice.bank_name}</p>
                  )}

                  {invoice.bank_account_number && (
                    <p>
                      Account Number: {invoice.bank_account_number}
                    </p>
                  )}

                  {invoice.bank_ifsc_code && (
                    <p>IFSC: {invoice.bank_ifsc_code}</p>
                  )}

                  {invoice.bank_branch_name && (
                    <p>Bank Branch: {invoice.bank_branch_name}</p>
                  )}
                </div>
              )}

              {showUpi && invoice.upi_id && (
                <div className="invoice-upi-details">
                  <strong>UPI Payment</strong>

                  {invoice.upi_payee_name && (
                    <p>Payee: {invoice.upi_payee_name}</p>
                  )}

                  <p>UPI ID: {invoice.upi_id}</p>
                </div>
              )}
            </section>
          )}

          {invoice.notes && (
            <section className="invoice-notes">
              <strong>Order Notes</strong>
              <p>{invoice.notes}</p>
            </section>
          )}

          <footer className="invoice-footer">
            <strong>
              Thank you for visiting {restaurantName}!
            </strong>

            <p>We appreciate your business.</p>

            <small>This is a computer-generated invoice.</small>
          </footer>
        </div>
      </div>
    </div>
  );
}
