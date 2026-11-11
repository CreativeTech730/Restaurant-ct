
import { useEffect, useState } from "react";
import { Save, RotateCcw, Store, MapPin, Globe, Phone, Mail } from "lucide-react";
import api from "../../services/api";
import "./Settings.css";

const initialForm = {
  legal_name: "",
  display_name: "",
  email: "",
  phone: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "",
  postal_code: "",
  website: "",
  country_code: "IN",
  currency_code: "INR",
  timezone: "Asia/Kolkata",
  locale: "en-IN"
};

function RestaurantProfile() {
  const [form, setForm] = useState(initialForm);
  const [originalForm, setOriginalForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/restaurant/profile");
      const restaurant = response.data.restaurant;

      const profile = {
        legal_name: restaurant.legal_name || "",
        display_name: restaurant.display_name || "",
        email: restaurant.email || "",
        phone: restaurant.phone || "",
        address_line1: restaurant.address_line1 || "",
        address_line2: restaurant.address_line2 || "",
        city: restaurant.city || "",
        state: restaurant.state || "",
        postal_code: restaurant.postal_code || "",
        website: restaurant.website || "",
        country_code: restaurant.country_code || "IN",
        currency_code: restaurant.currency_code || "INR",
        timezone: restaurant.timezone || "Asia/Kolkata",
        locale: restaurant.locale || "en-IN"
      };

      setForm(profile);
      setOriginalForm(profile);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load restaurant profile."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value
    }));

    setSuccess("");
  };

  const handleCancel = () => {
    setForm(originalForm);
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.put("/restaurant/profile", form);

      setSuccess(
        response.data.message || "Restaurant profile updated successfully."
      );

      await fetchProfile();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to save restaurant profile."
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="settings-loading">
        <div className="settings-spinner"></div>
        <p>Loading restaurant profile...</p>
      </div>
    );
  }

  return (
    <div className="settings-page">
      <div className="settings-heading">
        <div>
          <span className="settings-eyebrow">RESTAURANT SETTINGS</span>
          <h1>Restaurant Profile</h1>
          <p>Manage your restaurant information and business details.</p>
        </div>
        <div className="settings-heading-icon">
          <Store size={25} />
        </div>
      </div>

      {error && <div className="settings-alert error">{error}</div>}
      {success && <div className="settings-alert success">{success}</div>}

      <form onSubmit={handleSubmit}>
        <section className="settings-card">
          <div className="settings-card-heading">
            <div className="settings-section-icon">
              <Store size={20} />
            </div>
            <div>
              <h2>Basic Information</h2>
              <p>Your restaurant's official business details.</p>
            </div>
          </div>

          <div className="settings-form-grid">
            <div className="settings-field">
              <label>Restaurant Display Name *</label>
              <input
                name="display_name"
                value={form.display_name}
                onChange={handleChange}
                required
                maxLength={150}
                placeholder="Enter restaurant name"
              />
            </div>

            <div className="settings-field">
              <label>Legal Business Name *</label>
              <input
                name="legal_name"
                value={form.legal_name}
                onChange={handleChange}
                required
                maxLength={150}
                placeholder="Enter legal name"
              />
            </div>

            <div className="settings-field">
              <label>Email Address</label>
              <div className="settings-input-icon">
                <Mail size={17} />
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  maxLength={150}
                  placeholder="restaurant@example.com"
                />
              </div>
            </div>

            <div className="settings-field">
              <label>Phone Number</label>
              <div className="settings-input-icon">
                <Phone size={17} />
                <input
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  maxLength={30}
                  placeholder="Enter phone number"
                />
              </div>
            </div>

            <div className="settings-field full-width">
              <label>Website</label>
              <div className="settings-input-icon">
                <Globe size={17} />
                <input
                  type="url"
                  name="website"
                  value={form.website}
                  onChange={handleChange}
                  maxLength={255}
                  placeholder="https://www.example.com"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <div className="settings-section-icon">
              <MapPin size={20} />
            </div>
            <div>
              <h2>Business Address</h2>
              <p>Enter your restaurant's location details.</p>
            </div>
          </div>

          <div className="settings-form-grid">
            <div className="settings-field full-width">
              <label>Address Line 1</label>
              <input
                name="address_line1"
                value={form.address_line1}
                onChange={handleChange}
                maxLength={255}
                placeholder="Building, street and area"
              />
            </div>

            <div className="settings-field full-width">
              <label>Address Line 2</label>
              <input
                name="address_line2"
                value={form.address_line2}
                onChange={handleChange}
                maxLength={255}
                placeholder="Landmark or additional address"
              />
            </div>

            <div className="settings-field">
              <label>City</label>
              <input
                name="city"
                value={form.city}
                onChange={handleChange}
                maxLength={100}
                placeholder="Enter city"
              />
            </div>

            <div className="settings-field">
              <label>State</label>
              <input
                name="state"
                value={form.state}
                onChange={handleChange}
                maxLength={100}
                placeholder="Enter state"
              />
            </div>

            <div className="settings-field">
              <label>Postal Code</label>
              <input
                name="postal_code"
                value={form.postal_code}
                onChange={handleChange}
                maxLength={20}
                placeholder="Enter postal code"
              />
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <div className="settings-section-icon">
              <Globe size={20} />
            </div>
            <div>
              <h2>Regional Settings</h2>
              <p>Configure your restaurant's regional preferences.</p>
            </div>
          </div>

          <div className="settings-form-grid">
            <div className="settings-field">
              <label>Country Code</label>
              <input
                name="country_code"
                value={form.country_code}
                onChange={handleChange}
                maxLength={2}
                placeholder="IN"
              />
            </div>

            <div className="settings-field">
              <label>Currency Code</label>
              <input
                name="currency_code"
                value={form.currency_code}
                onChange={handleChange}
                maxLength={3}
                placeholder="INR"
              />
            </div>

            <div className="settings-field">
              <label>Timezone</label>
              <input
                name="timezone"
                value={form.timezone}
                onChange={handleChange}
                maxLength={100}
                placeholder="Asia/Kolkata"
              />
            </div>

            <div className="settings-field">
              <label>Language / Locale</label>
              <input
                name="locale"
                value={form.locale}
                onChange={handleChange}
                maxLength={20}
                placeholder="en-IN"
              />
            </div>
          </div>
        </section>

        <div className="settings-actions">
          <button
            type="button"
            className="settings-cancel-btn"
            onClick={handleCancel}
            disabled={saving}
          >
            <RotateCcw size={17} />
            Cancel
          </button>

          <button
            type="submit"
            className="settings-save-btn"
            disabled={saving}
          >
            <Save size={17} />
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default RestaurantProfile;
