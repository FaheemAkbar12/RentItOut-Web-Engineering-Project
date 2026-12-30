const googleButton = `<div class="alternative">
      <div class="divider">or</div>
      <button type="button" class="auth-google"><svg aria-hidden="true" viewBox="0 0 24 24" width="18"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.29-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/><path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9Z"/><path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.6 10.6 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/></svg>Continue with Google</button>
    </div>`;

export function signupForm(host, clerk) {
  const attempt = clerk.client.signUp;
  host.innerHTML = `<div class="auth-root registration">
    <h1 class="auth-heading">Create your account</h1>
    <p class="auth-sub">Join RentItOut to rent, share and explore together.</p>
    <form>
      <label>Full name<input class="auth-input" name="fullName" autocomplete="name" placeholder="Enter your full name" maxlength="100" required pattern=".*\\S.*"></label>
      <label>Email address<input class="auth-input" type="email" name="emailAddress" autocomplete="email" placeholder="Enter your email address" required></label>
      <label>Password<input class="auth-input" type="password" name="password" autocomplete="new-password" placeholder="Create a password" required></label>
      <label>Confirm password<input class="auth-input" type="password" name="confirmPassword" autocomplete="new-password" placeholder="Repeat your password" required aria-describedby="signup-error"></label>
      <label class="reveal"><input type="checkbox">Show passwords</label>
      <div id="clerk-captcha"></div>
      <button class="auth-submit">Continue</button>
    </form>
    ${googleButton}
    <p id="signup-error" role="alert"></p>
    Already have an account? <a href="/login.html" class="auth-switch">Sign in</a>
  </div>`;
  const form = host.querySelector("form");
  const error = host.querySelector("[role=alert]");
  const fields = form.elements;
  const google = host.querySelector(".auth-google");
  const prepare = () =>
    attempt.prepareEmailAddressVerification({ strategy: "email_code" });
  let busy = false;
  async function run(action) {
    if (busy) return;
    busy = true;
    error.textContent = "";
    const buttons = host.querySelectorAll("button");
    buttons.forEach((b) => (b.disabled = true));
    try {
      await action();
    } catch (e) {
      error.textContent =
        e.errors?.[0]?.longMessage ||
        "Unable to complete signup. Please try again.";
    } finally {
      busy = false;
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  google.onclick = () =>
    run(() =>
      attempt.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: location.origin + "/signup.html#/sso-callback",
        redirectUrlComplete: location.origin + "/dashboard.html",
      }),
    );
  form.querySelector(".reveal input").onchange = (e) => {
    for (const field of [fields.password, fields.confirmPassword])
      field.type = e.target.checked ? "text" : "password";
  };
  form.oninput = () => {
    error.textContent = "";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (fields.password.value !== fields.confirmPassword.value) {
      error.textContent = "Passwords do not match.";
      fields.confirmPassword.focus();
      return;
    }
    const [firstName, ...rest] = fields.fullName.value.trim().split(/\s+/);
    run(async () => {
      await attempt.create({
        firstName,
        ...(rest.length && { lastName: rest.join(" ") }),
        emailAddress: fields.emailAddress.value.trim(),
        password: fields.password.value,
      });
      if (!host.isConnected) return;
      await prepare();
      if (!host.isConnected) return;
      verify();
    });
  };
  function verify() {
    host.querySelector("h1").textContent = "Verify your email";
    host.querySelector(".auth-sub").textContent =
      "Enter the verification code sent to your email.";
    host.querySelector(".alternative").remove();
    form.innerHTML = `<label>Verification code<input class="auth-input" name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
    <button class="auth-submit">Verify email</button>
    <button type="button" class="resend">Resend code</button>`;
    form.querySelector(".resend").onclick = () =>
      run(async () => {
        await prepare();
        host.querySelector(".auth-sub").textContent =
          "A new code has been sent.";
      });
    fields.code.focus();
    form.onsubmit = (e) => {
      e.preventDefault();
      run(async () => {
        const result = await attempt.attemptEmailAddressVerification({
          code: fields.code.value,
        });
        if (result.status !== "complete") {
          error.textContent =
            "Additional account details are required. Please return to signup.";
          return;
        }
        await clerk.setActive({ session: result.createdSessionId });
        location.replace("/dashboard.html");
      });
    };
  }
}

export function loginForm(host, clerk, options) {
  const attempt = clerk.client.signIn;
  host.innerHTML = `<div class="auth-root registration">
 <h1 class="auth-heading">Welcome back!</h1>
 <p class="auth-sub">Sign in to continue your RentItOut journey.</p>
 <form>
 <label>Email address<input class="auth-input" type="email" name="identifier" autocomplete="username" placeholder="Enter your email address" required></label>
 <label>Password<input class="auth-input" type="password" name="password" autocomplete="current-password" placeholder="Enter your password" required></label>
 <label class="reveal"><input type="checkbox">Show password</label>
 <p role="alert"></p>
 <button class="auth-submit">Continue</button>
 </form>
 ${googleButton}
 Don't have an account? <a href="/signup.html" class="auth-switch">Sign up</a>
 </div>`;
  const form = host.querySelector("form");
  const error = form.querySelector("[role=alert]");
  const password = form.elements.password;
  form.querySelector(".reveal input").onchange = (e) =>
    (password.type = e.target.checked ? "text" : "password");
  form.oninput = () => {
    error.textContent = "";
  };
  async function submit(action) {
    const buttons = host.querySelectorAll("button");
    if (buttons[0].disabled) return;
    buttons.forEach((button) => (button.disabled = true));
    error.textContent = "";
    try {
      await action();
    } catch (e) {
      error.textContent =
        e.status === 429
          ? "Too many attempts. Please try again later."
          : e.errors?.some((item) => item.code.startsWith("form_"))
            ? "Incorrect email or password."
            : "Unable to sign in. Please try again.";
    } finally {
      buttons.forEach((button) => (button.disabled = false));
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    submit(async () => {
      const result = await attempt.create({
        strategy: "password",
        identifier: form.elements.identifier.value.trim(),
        password: password.value,
      });
      if (!host.isConnected) return;
      if (
        [
          "needs_second_factor",
          "needs_client_trust",
          "needs_new_password",
        ].includes(result.status)
      ) {
        host.replaceChildren();
        clerk.mountSignIn(host, options);
        return;
      }
      if (result.status !== "complete" || !result.createdSessionId) {
        error.textContent =
          "Clerk requires additional verification for this account.";
        return;
      }
      await clerk.setActive({ session: result.createdSessionId });
      location.replace("/dashboard.html");
    });
  };
  host.querySelector(".auth-google").onclick = () =>
    submit(() =>
      attempt.authenticateWithRedirect({
        strategy: "oauth_google",
        redirectUrl: location.origin + "/login.html#/sso-callback",
        redirectUrlComplete: location.origin + "/dashboard.html",
      }),
    );
}
