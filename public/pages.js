const email = String(window.SOLARCRM_SALES_EMAIL || '').trim();
const salesPhone = String(window.SOLARCRM_SALES_PHONE || '').replace(/\D/g, '');
const booking = String(window.SOLARCRM_DEMO_BOOKING_URL || '').trim();
document.querySelectorAll('.public-nav-toggle').forEach(button => {
  const menu = document.getElementById(button.getAttribute('aria-controls'));
  if (!menu) return;
  const closeMenu = () => {
    button.setAttribute('aria-expanded', 'false');
    menu.classList.remove('is-open');
  };
  button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!expanded));
    menu.classList.toggle('is-open', !expanded);
  });
  menu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeMenu();
      button.focus();
    }
  });
});
const validEmail = /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email);
const validPhone = salesPhone.length >= 10 && salesPhone.length <= 15;
let validBooking = false;

try {
  validBooking = new URL(booking).protocol === 'https:';
} catch {
  validBooking = false;
}

document.querySelectorAll('[data-page-contact-email]').forEach(link => {
  link.classList.toggle('hidden', !validEmail);
  if (validEmail) {
    link.href = `mailto:${email}`;
    link.textContent = email;
  }
});

document.querySelectorAll('[data-page-contact-email-card]').forEach(card => {
  card.classList.toggle('hidden', !validEmail);
});

document.querySelectorAll('[data-page-contact-phone]').forEach(link => {
  link.classList.toggle('hidden', !validPhone);
  if (validPhone) {
    const displayPhone = salesPhone.startsWith('91') && salesPhone.length === 12
      ? `+91 ${salesPhone.slice(2)}`
      : `+${salesPhone}`;
    link.href = `tel:+${salesPhone}`;
    link.textContent = displayPhone;
  }
});

document.querySelectorAll('[data-page-booking]').forEach(link => {
  link.classList.toggle('hidden', !validBooking);
  if (validBooking) link.href = booking;
});

document.querySelectorAll('[data-page-booking-card]').forEach(card => {
  card.classList.toggle('hidden', !validBooking);
});
