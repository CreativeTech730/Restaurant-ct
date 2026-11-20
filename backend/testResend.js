require("dotenv").config();

const { sendEmail } = require("./services/emailService");

async function testEmail() {
  try {
    const response = await sendEmail({
      to: "karthiksuresh827@gmail.com",
      subject: "Restaurant SaaS - Resend Test",
      html: `
        <div style="font-family: Arial, sans-serif; padding: 20px;">
          <h2>Restaurant SaaS</h2>
          <p>Your Resend email integration is working successfully!</p>
          <p>This is a test email from your Node.js backend.</p>
        </div>
      `,
    });

    console.log("Email sent successfully!");
    console.log(response);
  } catch (error) {
    console.error("Failed to send email:", error.message);
  }
}

testEmail();