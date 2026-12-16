const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector("#nav-links");

document.querySelectorAll(".video-frame iframe[data-src]").forEach((frame) => {
  frame.src = frame.dataset.src;
  delete frame.dataset.src;
});

if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });
}

const quizForm = document.querySelector("#quiz-form");
if (quizForm) {
  quizForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const questions = [...quizForm.querySelectorAll(".quiz-question")];
    const unanswered = questions.filter((question) => !question.querySelector("input:checked"));
    if (unanswered.length) {
      unanswered[0].scrollIntoView({ behavior: "smooth", block: "center" });
      unanswered[0].querySelector("input")?.focus();
      const result = document.querySelector("#quiz-result");
      result.textContent = `أجب عن الأسئلة المتبقية (${unanswered.length}) قبل عرض النتيجة.`;
      return;
    }
    let score = 0;

    questions.forEach((question) => {
      const selected = question.querySelector("input:checked");
      const correct = selected?.value === question.dataset.answer;
      const oldExplanation = question.querySelector(".quiz-explanation");
      oldExplanation?.remove();
      question.classList.remove("is-correct", "is-incorrect");
      question.classList.add(correct ? "is-correct" : "is-incorrect");
      if (correct) score += 1;

      const explanation = document.createElement("p");
      explanation.className = "quiz-explanation";
      explanation.textContent = `${correct ? "إجابة صحيحة." : "راجع الإجابة."} ${question.dataset.explanation}`;
      question.append(explanation);
    });

    const result = document.querySelector("#quiz-result");
    result.textContent = `نتيجتك ${score} من ${questions.length}. راجع الأسئلة المظللة وحاول مرة أخرى.`;
    result.focus?.();
    try {
      localStorage.setItem("zaker-sah-last-quiz", JSON.stringify({
        score,
        total: questions.length,
        answeredAt: new Date().toISOString(),
      }));
    } catch {}
  });
}

const authButton = document.querySelector("#auth-button");
const teacherLoginButton = document.querySelector("#teacher-login-button");
const loginDialog = document.querySelector("#login-dialog");
const authGate = document.querySelector("#auth-gate");
const gateMessage = document.querySelector("#gate-message");
const rolePanel = document.querySelector("#role-panel");
const privacyPanel = document.querySelector("#privacy-panel");
const accessPanel = document.querySelector("#access-panel");
const setupNotice = document.querySelector("#setup-notice");

const supabaseConfig = window.SUPABASE_CONFIG || {};
let supabaseClient = null;

function showGateMessage(message, isError = false) {
  gateMessage.hidden = !message;
  gateMessage.textContent = message || "";
  gateMessage.dataset.error = String(isError);
}

function openLogin() {
  if (typeof loginDialog?.showModal === "function") loginDialog.showModal();
}

authButton?.addEventListener("click", openLogin);
teacherLoginButton?.addEventListener("click", openLogin);

const DEMO_ACCOUNT_KEY = "zaker-sah-local-account";

function readDemoAccount() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_ACCOUNT_KEY) || "null");
  } catch {
    return null;
  }
}

function writeDemoAccount(account) {
  try {
    localStorage.setItem(DEMO_ACCOUNT_KEY, JSON.stringify(account));
  } catch {}
}

function startDemoLogin(email) {
  const account = readDemoAccount() || { email };
  account.email = email;
  writeDemoAccount(account);
  loginDialog?.close();
  refreshDemoAccount();
}

function refreshDemoAccount() {
  const account = readDemoAccount();
  if (!account) return;

  authButton.textContent = account.email || "حسابي";
  authGate.hidden = false;
  rolePanel.hidden = Boolean(account.accountType);
  privacyPanel.hidden = !account.accountType || Boolean(account.privacyConsented);
  accessPanel.hidden = !account.accountType || !account.privacyConsented;

  if (!account.accountType) {
    showGateMessage("");
    document.querySelector("#gate-description").textContent = "اختر طالبًا أو مدرسًا.";
    return;
  }

  if (!account.privacyConsented) {
    showGateMessage("");
    document.querySelector("#gate-description").textContent = "نحتاج موافقة واضحة قبل المتابعة.";
    return;
  }

  if (account.accountType === "teacher" && account.teacherStatus !== "approved") {
    showGateMessage(account.teacherStatus === "pending"
      ? "طلبك كمدرس قيد المراجعة في نسخة التجربة."
      : "لم يتم اعتماد حسابك كمدرس بعد.");
    document.querySelector("#gate-description").textContent = "حالة حساب المدرس";
    accessPanel.hidden = true;
    return;
  }

  authGate.hidden = true;
  showGateMessage("");
}

function initDemoAuth() {
  setupNotice.hidden = true;
  authButton.removeAttribute("aria-disabled");
  authButton.setAttribute("title", "تسجيل الدخول للنسخة التجريبية");

  document.querySelector("#google-login")?.addEventListener("click", () => {
    startDemoLogin("student.google@example.com");
  });
  document.querySelector("#facebook-login")?.addEventListener("click", () => {
    startDemoLogin("student.facebook@example.com");
  });
  document.querySelector("#email-login-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = document.querySelector("#email-address").value.trim();
    if (email) startDemoLogin(email);
  });

  document.querySelector("#choose-student")?.addEventListener("click", () => {
    const account = readDemoAccount();
    if (!account) return;
    account.accountType = "student";
    writeDemoAccount(account);
    refreshDemoAccount();
  });

  document.querySelector("#choose-teacher")?.addEventListener("click", () => {
    const account = readDemoAccount();
    if (!account) return;
    account.accountType = "teacher";
    account.teacherStatus = "pending";
    writeDemoAccount(account);
    refreshDemoAccount();
  });

  document.querySelector("#save-consent")?.addEventListener("click", () => {
    const checkbox = document.querySelector("#privacy-consent");
    if (!checkbox.checked) {
      showGateMessage("يجب الموافقة على سياسة الخصوصية قبل المتابعة.", true);
      return;
    }
    const account = readDemoAccount();
    if (!account) return;
    account.privacyConsented = true;
    writeDemoAccount(account);
    refreshDemoAccount();
  });

  document.querySelector("#sign-out-button")?.addEventListener("click", () => {
    localStorage.removeItem(DEMO_ACCOUNT_KEY);
    authGate.hidden = true;
    authButton.textContent = "تسجيل الدخول";
  });

  refreshDemoAccount();
}

async function initAuth() {
  if (!supabaseConfig.url || !supabaseConfig.anonKey) {
    initDemoAuth();
    return;
  }

  try {
    if (!window.supabase?.createClient) {
      throw new Error("Supabase browser library is unavailable.");
    }
    supabaseClient = window.supabase.createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: { persistSession: true, detectSessionInUrl: true, autoRefreshToken: true },
    });
  } catch (error) {
    setupNotice.hidden = false;
    setupNotice.textContent = "تعذر تشغيل خدمة تسجيل الدخول حاليًا. حدّث الصفحة أو تحقق من اتصال الإنترنت.";
    return;
  }

  setupNotice.hidden = true;
  authButton.removeAttribute("aria-disabled");

  document.querySelector("#email-login-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.querySelector("#email-address").value.trim();
    const submit = event.currentTarget.querySelector("button");
    submit.disabled = true;
    let error;
    try {
      ({ error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${location.origin}${location.pathname}` },
      }));
    } catch {
      error = new Error("تعذر الاتصال بخدمة الدخول. تحقق من الإنترنت واتصال الموقع بالإنترنت.");
    }
    submit.disabled = false;
    if (error) {
      setupNotice.hidden = false;
      setupNotice.textContent = error.message;
    } else {
      loginDialog.close();
      showGateMessage("تم إرسال رابط الدخول إلى بريدك الإلكتروني.");
      authGate.hidden = false;
    }
  });

  document.querySelector("#choose-student")?.addEventListener("click", () => selectAccountType("student"));
  document.querySelector("#choose-teacher")?.addEventListener("click", () => selectAccountType("teacher"));
  document.querySelector("#save-consent")?.addEventListener("click", savePrivacyConsent);
  document.querySelector("#sign-out-button")?.addEventListener("click", signOut);
  document.querySelector("#payment-form")?.addEventListener("submit", submitPayment);

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session) refreshAccount(session);
  });

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) refreshAccount(session);
}

async function selectAccountType(accountType) {
  showGateMessage("جارٍ حفظ نوع الحساب...");
  let error;
  try {
    ({ error } = await supabaseClient.rpc("select_account_type", { requested_type: accountType }));
  } catch {
    error = new Error("تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت وحاول مرة أخرى.");
  }
  if (error) {
    showGateMessage(error.message, true);
    return;
  }
  showGateMessage("");
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) refreshAccount(session);
}

async function savePrivacyConsent() {
  const checkbox = document.querySelector("#privacy-consent");
  if (!checkbox.checked) {
    showGateMessage("يجب الموافقة على سياسة الخصوصية قبل المتابعة.", true);
    return;
  }
  let error;
  try {
    ({ error } = await supabaseClient.rpc("grant_privacy_consent", { consented_version: "2026-12-15" }));
  } catch {
    error = new Error("تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت وحاول مرة أخرى.");
  }
  if (error) {
    showGateMessage(error.message, true);
    return;
  }
  showGateMessage("");
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) refreshAccount(session);
}

async function signOut() {
  await supabaseClient.auth.signOut();
  authGate.hidden = true;
  authButton.textContent = "تسجيل الدخول";
  loginDialog?.close();
}

async function refreshAccount(session) {
  authButton.textContent = session.user.email || "حسابي";
  loginDialog?.close();

  let data, error;
  try {
    ({ data, error } = await supabaseClient.rpc("current_access_state"));
  } catch {
    data = null;
    error = new Error("تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت وحاول مرة أخرى.");
  }
  if (error) {
    authGate.hidden = false;
    showGateMessage(error.message, true);
    rolePanel.hidden = false;
    privacyPanel.hidden = true;
    accessPanel.hidden = true;
    return;
  }

  rolePanel.hidden = Boolean(data.account_type);
  privacyPanel.hidden = Boolean(data.privacy_consented);
  accessPanel.hidden = !data.account_type || !data.privacy_consented;

  if (!data.account_type) {
    authGate.hidden = false;
    showGateMessage("");
    document.querySelector("#gate-description").textContent = "اختر طالبًا أو مدرسًا.";
    return;
  }

  if (!data.privacy_consented) {
    authGate.hidden = false;
    showGateMessage("");
    document.querySelector("#gate-description").textContent = "نحتاج موافقة واضحة قبل تسجيل بيانات الدخول.";
    return;
  }

  if (data.account_type === "teacher" && data.teacher_status !== "approved") {
    authGate.hidden = false;
    showGateMessage(data.teacher_status === "pending"
      ? "طلبك كمدرس قيد المراجعة. لن نفعّل الصلاحية قبل الاعتماد اليدوي."
      : "لم يتم اعتماد حسابك كمدرس بعد.");
    document.querySelector("#gate-description").textContent = "حالة حساب المدرس";
    accessPanel.hidden = true;
    return;
  }

  if (!data.has_access) {
    authGate.hidden = false;
    document.querySelector("#gate-description").textContent = "يتطلب حسابك اشتراكًا أو فترة تسجيل مجانية.";
    document.querySelector("#access-description").textContent = data.payment_pending
      ? "طلب دفعك بانتظار مراجعة الفريق."
      : "لا يوجد اشتراك فعال حاليًا.";
    const paymentDetails = document.querySelector("#payment-details");
    paymentDetails.hidden = data.payment_pending || !data.period_open;
    document.querySelector("#wallet-number").textContent = data.wallet_number || "لم يُضبط رقم المحفظة بعد";
    return;
  }

  authGate.hidden = true;
  showGateMessage("");
}

async function submitPayment(event) {
  event.preventDefault();
  const reference = document.querySelector("#payment-reference").value.trim();
  const submit = event.currentTarget.querySelector("button");
  submit.disabled = true;
  let error;
  try {
    ({ error } = await supabaseClient.rpc("submit_payment_request", { payment_reference: reference }));
  } catch {
    error = new Error("تعذر الاتصال بقاعدة البيانات. تحقق من الإنترنت وحاول مرة أخرى.");
  }
  submit.disabled = false;
  if (error) {
    showGateMessage(error.message, true);
    return;
  }
  showGateMessage("تم إرسال طلب الاشتراك للمراجعة.");
  document.querySelector("#payment-details").hidden = true;
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session) refreshAccount(session);
}

initAuth();
