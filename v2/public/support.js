const form = document.querySelector("#request"),
  result = document.querySelector("#result"),
  button = form.querySelector("button");
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  result.textContent = "Saving your request…";
  try {
    const data = Object.fromEntries(new FormData(form));
    data.email = data.email.trim();
    data.message = data.message.trim();
    if (data.message.length < 10) {
      result.textContent = "Please enter at least 10 characters.";
      return;
    }
    const response = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json();
    if (response.status === 201 && body.receipt) {
      form.reset();
      form.hidden = true;
      result.textContent =
        "Request received. Your reference is " +
        body.receipt +
        ". Keep it for follow-up. No automatic email is sent.";
    } else
      result.textContent =
        body.error || "Could not confirm receipt. Try again later.";
  } catch {
    result.textContent =
      "Could not confirm receipt. Check your connection and try again.";
  } finally {
    button.disabled = false;
    result.focus();
  }
});
