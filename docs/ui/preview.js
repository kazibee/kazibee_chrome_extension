// Design-only feedback. Intentionally does not invoke runtime or grant authority.
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-demo]');
  if (!button) return;
  const feedback = document.getElementById('demo-feedback');
  const message = 'Mockup only: ' + button.textContent.trim() + '. No runtime state changed.';
  feedback.textContent = '';
  requestAnimationFrame(() => { feedback.textContent = message; });
});
