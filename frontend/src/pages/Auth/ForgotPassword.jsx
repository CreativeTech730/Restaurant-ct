
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Utensils,
  Mail,
  ShieldCheck,
  Lock,
  Eye,
  EyeOff
} from "lucide-react";

import api from "../../services/api";
import "./Auth.css";

export default function ForgotPassword() {
  const [step, setStep] = useState(1);

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  // RESEND OTP STATES
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  // OTP RESEND COUNTDOWN
  useEffect(() => {
    if (step !== 2 || resendCountdown <= 0) return;

    const timer = setTimeout(() => {
      setResendCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [step, resendCountdown]);

  // STEP 1: SEND OTP TO REGISTERED EMAIL
  const handleEmailSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const response = await api.post("/auth/check-reset-email", {
        email: email.trim().toLowerCase()
      });

      if (response.data.success) {
        setStep(2);
        setOtp("");
        setResendCountdown(30);

        setSuccess(
          "OTP has been sent to your registered email address."
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to send OTP. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // RESEND OTP
  const handleResendOTP = async () => {
    setError("");
    setSuccess("");
    setResendLoading(true);

    try {
      const response = await api.post("/auth/check-reset-email", {
        email: email.trim().toLowerCase()
      });

      if (response.data.success) {
        setOtp("");
        setResendCountdown(30);

        setSuccess("A new OTP has been sent to your email.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to resend OTP. Please try again."
      );
    } finally {
      setResendLoading(false);
    }
  };

  // STEP 2: VERIFY OTP THROUGH BACKEND
  const handleOtpSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");
    setLoading(true);

    if (!/^\d{6}$/.test(otp)) {
      setError("Please enter a valid 6-digit OTP.");
      setLoading(false);
      return;
    }

    try {
      const response = await api.post("/auth/verify-reset-otp", {
        email: email.trim().toLowerCase(),
        otp
      });

      if (response.data.success) {
        setStep(3);
        setSuccess("OTP verified successfully.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Invalid or expired OTP. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // STEP 3: RESET PASSWORD THROUGH BACKEND
  const handlePasswordSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await api.post("/auth/reset-password", {
        email: email.trim().toLowerCase(),
        otp,
        newPassword
      });

      if (response.data.success) {
        setStep(4);
        setSuccess("Password reset successfully.");
        setNewPassword("");
        setConfirmPassword("");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to reset password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // CHANGE EMAIL
  const handleChangeEmail = () => {
    setStep(1);
    setOtp("");
    setResendCountdown(0);
    setError("");
    setSuccess("");
  };

  // GO BACK TO OTP
  const handleBackToOtp = () => {
    setStep(2);
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    setSuccess("");
  };

  return (
    <div className="auth-page">

      {/* BRAND */}
      <div className="auth-brand">
        <div className="brand-icon">
          <Utensils size={25} />
        </div>

        <span>Restaurant SaaS</span>
      </div>

      {/* AUTH CARD */}
      <div className="auth-card">

        {/* HEADER */}
        <div className="auth-heading">
          <div className="auth-symbol">
            {step === 1 && <Mail size={26} />}
            {step === 2 && <ShieldCheck size={26} />}
            {step === 3 && <Lock size={26} />}
            {step === 4 && <ShieldCheck size={26} />}
          </div>

          <h1>
            {step === 1 && "Forgot Password?"}
            {step === 2 && "Verify OTP"}
            {step === 3 && "Create New Password"}
            {step === 4 && "Password Reset"}
          </h1>

          <p>
            {step === 1 &&
              "Enter your registered email to recover your account."}

            {step === 2 &&
              `Enter the 6-digit OTP sent to ${email}.`}

            {step === 3 &&
              "Create a new password for your account."}

            {step === 4 &&
              "Your password has been successfully updated."}
          </p>
        </div>

        {/* ERROR MESSAGE */}
        {error && (
          <div className="auth-error">
            {error}
          </div>
        )}

        {/* SUCCESS MESSAGE */}
        {success && (
          <div className="auth-success">
            {success}
          </div>
        )}

        {/* STEP 1: EMAIL */}
        {step === 1 && (
          <form onSubmit={handleEmailSubmit}>

            <label>Email address</label>

            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
                setSuccess("");
              }}
              placeholder="Enter your registered email"
              autoComplete="email"
              required
            />

            <button
              className="auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? "Sending OTP..." : "Send OTP"}
            </button>

          </form>
        )}

        {/* STEP 2: OTP */}
        {step === 2 && (
          <form onSubmit={handleOtpSubmit}>

            <label>6-digit OTP</label>

            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                setOtp(
                  e.target.value.replace(/\D/g, "").slice(0, 6)
                );
                setError("");
                setSuccess("");
              }}
              placeholder="Enter OTP"
              required
            />

            <button
              className="auth-submit"
              type="submit"
              disabled={loading || resendLoading}
            >
              {loading ? "Verifying OTP..." : "Verify OTP"}
            </button>

            {/* RESEND OTP */}
            <button
              className="auth-secondary"
              type="button"
              onClick={handleResendOTP}
              disabled={resendCountdown > 0 || resendLoading || loading}
            >
              {resendLoading
                ? "Sending OTP..."
                : resendCountdown > 0
                ? `Resend OTP in ${resendCountdown}s`
                : "Resend OTP"}
            </button>

            <button
              className="auth-secondary"
              type="button"
              onClick={handleChangeEmail}
              disabled={loading || resendLoading}
            >
              Change Email
            </button>

          </form>
        )}

        {/* STEP 3: NEW PASSWORD */}
        {step === 3 && (
          <form onSubmit={handlePasswordSubmit}>

            <label>New password</label>

            <div className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setError("");
                }}
                placeholder="Enter new password"
                autoComplete="new-password"
                required
                minLength={8}
              />

              <button
                type="button"
                onClick={() =>
                  setShowPassword(!showPassword)
                }
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
              >
                {showPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            <label>Confirm new password</label>

            <div className="password-field">
              <input
                type={showConfirmPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  setError("");
                }}
                placeholder="Confirm new password"
                autoComplete="new-password"
                required
                minLength={8}
              />

              <button
                type="button"
                onClick={() =>
                  setShowConfirmPassword(!showConfirmPassword)
                }
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
              >
                {showConfirmPassword ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            <button
              className="auth-submit"
              type="submit"
              disabled={loading}
            >
              {loading ? "Resetting Password..." : "Reset Password"}
            </button>

            <button
              className="auth-secondary"
              type="button"
              onClick={handleBackToOtp}
              disabled={loading}
            >
              Back to OTP
            </button>

          </form>
        )}

        {/* STEP 4: SUCCESS */}
        {step === 4 && (
          <div className="forgot-complete">

            <div className="forgot-success-icon">
              <ShieldCheck size={32} />
            </div>

            <p>
              Your password has been changed successfully.
              You can now log in using your new password.
            </p>

            <Link
              to="/login"
              className="auth-submit forgot-login-button"
            >
              Go to Login
            </Link>

          </div>
        )}

        {/* BACK TO LOGIN */}
        {step !== 4 && (
          <p className="auth-footer">
            <Link
              to="/login"
              className="forgot-back-link"
            >
              <ArrowLeft size={15} />
              Back to Login
            </Link>
          </p>
        )}

      </div>
    </div>
  );
}
