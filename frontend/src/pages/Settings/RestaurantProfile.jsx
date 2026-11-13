
import { useEffect, useState } from "react";
import {
  Save,
  RotateCcw,
  Store,
  MapPin,
  Globe,
  Phone,
  Mail,
  ImagePlus,
  Upload,
  X
} from "lucide-react";

import api from "../../services/api";
import "./Settings.css";

const initialForm = {
  legal_name: "",
  display_name: "",
  email: "",
  phone: "",
  gstin: "",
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

  // Restaurant logo states
  const [logoPath, setLogoPath] = useState("");
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);

  // Load restaurant profile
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
        gstin: restaurant.gstin || "",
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

      setLogoPath(restaurant.logo_path || "");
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

  // Create and clean up local image preview
  useEffect(() => {
    if (!logoFile) {
      setLogoPreview("");
      return;
    }

    const previewUrl = URL.createObjectURL(logoFile);

    setLogoPreview(previewUrl);

    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [logoFile]);

  // Build the complete logo URL
  const getLogoUrl = (logo) => {
    if (!logo) return "";

    const baseURL = api.defaults.baseURL || window.location.origin;
    const origin = new URL(baseURL, window.location.origin).origin;

    return new URL(logo, origin).toString();
  };

  // Update form fields
  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: name === "gstin" ? value.toUpperCase() : value
    }));

    setError("");
    setSuccess("");
  };

  // Cancel profile changes
  const handleCancel = () => {
    setForm(originalForm);
    setError("");
    setSuccess("");
  };

  // Save restaurant profile
  const handleSubmit = async (event) => {
    event.preventDefault();

    try {
      setSaving(true);
      setError("");
      setSuccess("");

      const response = await api.put("/restaurant/profile", form);

      setSuccess(
        response.data.message ||
        "Restaurant profile updated successfully."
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

  // Select restaurant logo
  const handleLogoChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Only JPG, PNG and WebP images are allowed.");
      event.target.value = "";
      return;
    }
    const maxSize = 2 * 1024 * 1024; // 2 MB

    if (file.size > maxSize) {
      setError(`Image is too large. Selected: ${(file.size / 1024).toFixed(2)} KB. Maximum allowed: 2048 KB.`);
      event.target.value = "";
      return;
    }

    setLogoFile(file);
    setError("");
    setSuccess("");
  };

  // Upload restaurant logo
  const handleLogoUpload = async () => {
    if (!logoFile) {
      setError("Please select a logo image first.");
      return;
    }

    try {
      setUploadingLogo(true);
      setError("");
      setSuccess("");

      const formData = new FormData();

      formData.append("logo", logoFile);

      const response = await api.post(
        "/restaurant/profile/logo",
        formData
      );

      setLogoPath(response.data.logo_path);
      setLogoFile(null);

      setSuccess(
        response.data.message ||
        "Restaurant logo uploaded successfully."
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to upload restaurant logo."
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  // Cancel logo selection
  const handleLogoCancel = () => {
    setLogoFile(null);
    setError("");
    setSuccess("");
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

      {/* Page Heading */}
      <div className="settings-heading">
        <div>
          <span className="settings-eyebrow">
            RESTAURANT SETTINGS
          </span>

          <h1>Restaurant Profile</h1>

          <p>
            Manage your restaurant information and business details.
          </p>
        </div>

        <div className="settings-heading-icon">
          <Store size={25} />
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="settings-alert error">
          {error}
        </div>
      )}

      {success && (
        <div className="settings-alert success">
          {success}
        </div>
      )}

      <form onSubmit={handleSubmit}>

        {/* BASIC INFORMATION */}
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

            <div className="settings-field">
              <label>GSTIN Number</label>

              <input
                name="gstin"
                value={form.gstin}
                onChange={handleChange}
                maxLength={15}
                placeholder="Enter 15-character GSTIN"
                style={{ textTransform: "uppercase" }}
              />

              <small>
                Enter your restaurant's GST registration number.
                Leave empty if GST is not applicable.
              </small>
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

        {/* BUSINESS ADDRESS */}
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

        {/* RESTAURANT LOGO */}
        <section className="settings-card">

          <div className="settings-card-heading">
            <div className="settings-section-icon">
              <ImagePlus size={20} />
            </div>

            <div>
              <h2>Restaurant Logo</h2>
              <p>
                Upload your restaurant logo for invoices and receipts.
              </p>
            </div>
          </div>

          <div className="settings-form-grid">

            <div className="settings-field full-width">

              <label>Logo Image</label>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "24px",
                  flexWrap: "wrap",
                  marginTop: "10px"
                }}
              >

                {/* Logo Preview */}
                <div
                  style={{
                    width: "140px",
                    height: "140px",
                    border: "1px dashed #cbd5d0",
                    borderRadius: "14px",
                    padding: "12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "#ffffff",
                    overflow: "hidden"
                  }}
                >
                  {(logoPreview || logoPath) ? (
                    <img
                      src={
                        logoPreview ||
                        getLogoUrl(logoPath)
                      }
                      alt="Restaurant logo"
                      style={{
                        maxWidth: "100%",
                        maxHeight: "100%",
                        objectFit: "contain"
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        textAlign: "center",
                        color: "#8b9a91"
                      }}
                    >
                      <ImagePlus size={35} />

                      <p style={{ fontSize: "12px" }}>
                        No Logo
                      </p>
                    </div>
                  )}
                </div>

                {/* Upload Controls */}
                <div
                  style={{
                    flex: 1,
                    minWidth: "220px"
                  }}
                >
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoChange}
                    disabled={uploadingLogo}
                  />

                  <small
                    style={{
                      display: "block",
                      marginTop: "10px",
                      color: "#718078"
                    }}
                  >
                    Supported formats: JPG, JPEG, PNG and WebP.
                    Maximum size: 2 MB.
                  </small>

                  {logoFile && (
                    <p
                      style={{
                        marginTop: "10px",
                        fontSize: "13px"
                      }}
                    >
                      Selected: {logoFile.name}
                    </p>
                  )}

                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      flexWrap: "wrap",
                      marginTop: "15px"
                    }}
                  >
                    <button
                      type="button"
                      className="settings-save-btn"
                      onClick={handleLogoUpload}
                      disabled={!logoFile || uploadingLogo}
                    >
                      <Upload size={17} />

                      {uploadingLogo
                        ? "Uploading..."
                        : "Upload Logo"}
                    </button>

                    {logoFile && (
                      <button
                        type="button"
                        className="settings-cancel-btn"
                        onClick={handleLogoCancel}
                        disabled={uploadingLogo}
                      >
                        <X size={17} />
                        Cancel
                      </button>
                    )}
                  </div>

                </div>
              </div>
            </div>
          </div>
        </section>

        {/* REGIONAL SETTINGS */}
        <section className="settings-card">

          <div className="settings-card-heading">
            <div className="settings-section-icon">
              <Globe size={20} />
            </div>

            <div>
              <h2>Regional Settings</h2>
              <p>
                Configure your restaurant's regional preferences.
              </p>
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

        {/* FORM ACTIONS */}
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
