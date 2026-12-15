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

const quizForm = document.querySelector("#mock-quiz");
if (quizForm) {
  quizForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const questions = [...quizForm.querySelectorAll(".quiz-question")];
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
  });
}
