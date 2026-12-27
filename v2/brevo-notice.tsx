import React from "react";

export function BrevoNotice() {
  return (
    <p className="brevo-notice">
      <strong>Before you connect</strong> · InboxIQ is independent. Brevo has
      not reviewed, tested, certified, approved or endorsed this integration.
      You install and use it at your own risk.{" "}
      <a href="/terms.html" target="_blank" rel="noopener">
        Terms of service
      </a>{" "}
      ·{" "}
      <a href="/privacy.html" target="_blank" rel="noopener">
        Privacy policy
      </a>
    </p>
  );
}
