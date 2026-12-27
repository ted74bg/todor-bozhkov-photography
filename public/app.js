let lang = 'en';

const languageButton = document.getElementById('language');
const gallery = document.getElementById('gallery');
const lightbox = document.getElementById('lightbox');
const lightboxImage = lightbox.querySelector('img');

let photos = [];
let currentIndex = 0;

// LANGUAGE
function setLanguage(next) {
  lang = next;
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-en][data-bg]').forEach(el => {
    el.innerHTML = el.dataset[lang];
  });

  languageButton.textContent = lang === 'en' ? 'BG' : 'EN';

  updateGalleryCaptions();

  if (!lightbox.hidden) {
    showPhoto(currentIndex);
  }
}

languageButton.addEventListener('click', () => {
  setLanguage(lang === 'en' ? 'bg' : 'en');
});

document.getElementById('year').textContent =
  new Date().getFullYear();

// LIGHTBOX NAVIGATION BUTTONS
const previousButton = document.createElement('button');
const nextButton = document.createElement('button');

previousButton.className = 'lightbox-nav lightbox-prev';
nextButton.className = 'lightbox-nav lightbox-next';

previousButton.textContent = '‹';
nextButton.textContent = '›';

previousButton.setAttribute('aria-label', 'Previous photograph');
nextButton.setAttribute('aria-label', 'Next photograph');

lightbox.append(previousButton, nextButton);

// NAVIGATION STYLE
const style = document.createElement('style');

style.textContent = `
  #lightbox {
    position: fixed;
    z-index: 9999;
  }

  .lightbox-nav {
    position: fixed;
    top: 50%;
    transform: translateY(-50%);
    z-index: 10001;
    width: 52px;
    height: 72px;
    border: none;
    background: rgba(0,0,0,.45);
    color: white;
    font-size: 58px;
    line-height: 1;
    cursor: pointer;
    transition: background .2s, color .2s;
  }

  .lightbox-nav:hover {
    background: rgba(232,117,50,.9);
    color: white;
  }

  .lightbox-prev {
    left: 18px;
  }

  .lightbox-next {
    right: 18px;
  }

  @media(max-width:700px) {
    .lightbox-nav {
      width: 40px;
      height: 58px;
      font-size: 46px;
    }

    .lightbox-prev {
      left: 5px;
    }

    .lightbox-next {
      right: 5px;
    }
  }
`;

document.head.append(style);

// SHOW PHOTO
function showPhoto(index) {
  if (!photos.length) return;

  currentIndex = (index + photos.length) % photos.length;

  const photo = photos[currentIndex];

  lightboxImage.src =
    '/media/' + encodeURIComponent(photo.key);

  lightboxImage.alt =
    (lang === 'en' ? photo.titleEn : photo.titleBg) || '';

  lightbox.hidden = false;
}

// PREVIOUS / NEXT
previousButton.addEventListener('click', e => {
  e.stopPropagation();
  showPhoto(currentIndex - 1);
});

nextButton.addEventListener('click', e => {
  e.stopPropagation();
  showPhoto(currentIndex + 1);
});

// KEYBOARD
document.addEventListener('keydown', e => {
  if (lightbox.hidden) return;

  if (e.key === 'ArrowLeft') {
    showPhoto(currentIndex - 1);
  }

  if (e.key === 'ArrowRight') {
    showPhoto(currentIndex + 1);
  }

  if (e.key === 'Escape') {
    lightbox.hidden = true;
  }
});

// GALLERY CAPTIONS
function updateGalleryCaptions() {
  gallery.querySelectorAll('figure').forEach((fig, index) => {
    const photo = photos[index];
    if (!photo) return;

    const img = fig.querySelector('img');
    const cap = fig.querySelector('figcaption');

    const title =
      (lang === 'en' ? photo.titleEn : photo.titleBg) || '';

    img.alt = title || 'Todor Bozhkov Photography';
    cap.textContent = title;
  });
}

// LOAD PHOTOS
async function loadPhotos() {
  try {
    const response = await fetch('/api/photos');

    if (!response.ok) {
      throw new Error('API unavailable');
    }

    photos = await response.json();

    gallery.innerHTML = '';

    if (!photos.length) {
      const p = document.createElement('p');
      p.className = 'muted';

      p.textContent = lang === 'en'
        ? 'The portfolio is being curated. Please visit again soon.'
        : 'Портфолиото се подготвя. Посетете отново скоро.';

      gallery.append(p);
      return;
    }

    photos.forEach((photo, index) => {
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      const caption = document.createElement('figcaption');

      img.loading = 'lazy';
      img.src = '/media/' + encodeURIComponent(photo.key);

      const title =
        (lang === 'en' ? photo.titleEn : photo.titleBg) || '';

      img.alt = title || 'Todor Bozhkov Photography';
      caption.textContent = title;

      figure.append(img, caption);

      figure.addEventListener('click', () => {
        showPhoto(index);
      });

      gallery.append(figure);
    });

  } catch (error) {
    gallery.innerHTML =
      '<p class="muted">Gallery will be available after the site is connected to Cloudflare.</p>';
  }
}

// CLOSE LIGHTBOX
document.getElementById('close-lightbox').addEventListener('click', () => {
  lightbox.hidden = true;
});

lightbox.addEventListener('click', e => {
  if (e.target === lightbox) {
    lightbox.hidden = true;
  }
});

// START
loadPhotos();
