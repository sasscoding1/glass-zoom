# Glass zoom

A glass lens for product photos. Move over the photo and the lens magnifies it, with a rim that bends the picture like real glass. One custom element, no dependencies.

**Demo:** https://codepen.io/shoron-wordpress-shopify-developer/pen/GgEKRwm

```html
<glass-zoom zoom="2.5" size="200" src="photo-large.jpg">
  <img src="photo.jpg" alt="Orange watch with a patterned dial">
</glass-zoom>
<script type="module" src="glass-zoom.js"></script>
```

## Options

| Attribute | Default | What it does |
|---|---|---|
| `zoom` | `2.5` | Magnification, from 1.2 to 8 |
| `size` | `200` | Lens width in pixels, from 80 to 480. Never more than half the photo |
| `src` | the photo itself | A larger version of the photo, loaded only when the lens is first used |
| `label` | English text | Name of the zoom button for screen readers. Set it on shops in other languages |

## How people use it

- **Mouse:** move over the photo.
- **Touch:** tap the round button, then drag. The lens stays above the finger. Until then the page scrolls as usual.
- **Keyboard:** press the round button, move with the arrow keys, change the zoom with `+` and `-`, close with `Escape`.

## Shopify

1. In **Online Store > Themes > Edit code**, add `glass-zoom.js` to `assets` and [`shopify/glass-zoom.liquid`](shopify/glass-zoom.liquid) to `snippets`.
2. Show it in your product section:

   ```liquid
   {% render 'glass-zoom', image: product.featured_image, zoom: 2.5, size: 200 %}
   ```

Work on a copy of your theme. Most themes already have a photo gallery, so replace its image instead of adding a second one.

## WordPress

Upload `glass-zoom.js` to your child theme and load it in `functions.php` (WordPress 6.5 or newer):

```php
add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_script_module( 'glass-zoom', get_stylesheet_directory_uri() . '/glass-zoom.js' );
} );
```

Then put the HTML from the top of this page, without the script line, in a Custom HTML block.

## How it works

- The lens is a small WebGL 2 canvas. Only the lens is drawn, and only when it moves.
- The middle magnifies evenly. Near the rim the sampling point moves outward, a little differently for red, green and blue.
- It follows `object-fit: contain` and `cover`, so the lens matches a cropped photo.
- Without WebGL 2, it becomes a plain round magnifier. The same happens when the photo is on another domain that sends no CORS header.

## Limits

- `object-position` is not read. A cropped photo is expected to be centred.
- Changing the photo later, for example for another variant, needs a new `src` on `<glass-zoom>`.
- Checked in a Chromium browser. Not yet tried in a live Shopify or WordPress store, or on a real phone.

## Tests

The position and size calculations have unit tests:

```
node --test
```

To see the demo on your own computer, serve the folder with any local web server and open `demo/`.

Made by [Sheikh Abu Sufian Shoron](https://github.com/sasscoding1), WordPress and Shopify developer at [Thecodude](https://thecodude.com/). Built with help from an AI coding assistant.
