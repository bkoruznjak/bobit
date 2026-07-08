document.addEventListener('DOMContentLoaded', function () {
  loadHeader();
  loadFooter();
  initContactForm();
});

async function loadHeader() {
  var container = document.getElementById('header-container');
  if (!container) return;

  try {
    var response = await fetch('header.html');
    container.innerHTML = await response.text();
    initMobileNav();
    setActiveNavLink();
  } catch (err) {
    console.error('Error loading header:', err);
  }
}

async function loadFooter() {
  var container = document.getElementById('footer-container');
  if (!container) return;

  try {
    var response = await fetch('footer.html');
    container.innerHTML = await response.text();

    var yearEl = document.getElementById('currentYear');
    if (yearEl) {
      yearEl.textContent = new Date().getFullYear();
    }
  } catch (err) {
    console.error('Error loading footer:', err);
  }
}

function initMobileNav() {
  var toggle = document.getElementById('nav-toggle');
  var menu = document.getElementById('nav-menu');
  if (!toggle || !menu) return;

  function closeMenu() {
    menu.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
  }

  toggle.addEventListener('click', function () {
    var isOpen = menu.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', isOpen);
  });

  menu.querySelectorAll('a').forEach(function (link) {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) {
      closeMenu();
      toggle.focus();
    }
  });
}

function setActiveNavLink() {
  var page = document.body.dataset.page;
  if (!page) return;

  var link = document.querySelector('[data-nav="' + page + '"]');
  if (link) {
    link.classList.add('is-active');
    link.setAttribute('aria-current', 'page');
  }
}

function initContactForm() {
  var form = document.getElementById('contactForm');
  if (!form) return;

  form.addEventListener('submit', function () {
    var btn = form.querySelector('button[type="submit"]');
    if (btn) {
      btn.textContent = 'Sending...';
      btn.disabled = true;
    }
  });
}
