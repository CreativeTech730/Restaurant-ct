
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Store, Utensils } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import "./Auth.css";

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    restaurantName: ""
  });

  const handleChange = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      await register(form);
      navigate("/dashboard");
    } catch (err) {
      setError(
        err.response?.data?.message || "Registration failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand">
        <div className="brand-icon"><Utensils size={25} /></div>
        <span>Restaurant SaaS</span>
      </div>

      <div className="auth-card register-card">
        <div className="auth-heading">
          <div className="auth-symbol"><Store size={26} /></div>
          <h1>Create your restaurant account</h1>
          <p>Get started with your restaurant management platform.</p>
        </div>

        {error && <div className="auth-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <label>Owner name</label>
          <input name="name" value={form.name} onChange={handleChange}
            placeholder="Enter your full name" required />

          <label>Restaurant name</label>
          <input name="restaurantName" value={form.restaurantName}
            onChange={handleChange} placeholder="Enter restaurant name" required />

          <label>Email address</label>
          <input type="email" name="email" value={form.email}
            onChange={handleChange} placeholder="you@example.com" required />

          <label>Phone number</label>
          <input type="tel" name="phone" value={form.phone}
            onChange={handleChange} placeholder="Enter phone number" />

          <label>Password</label>
          <div className="password-field">
            <input type={showPassword ? "text" : "password"}
              name="password" value={form.password} onChange={handleChange}
              placeholder="Minimum 8 characters" minLength={8} required />
            <button type="button" onClick={() => setShowPassword(!showPassword)}>
              {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>

          <button className="auth-submit" disabled={loading}>
            {loading ? "Creating account..." : "Create restaurant account"}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  );
}
