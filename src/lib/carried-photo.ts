/**
 * The photo chosen on the Create page, kept in this tab's memory so the template picked next opens with it already in
 * place. Nothing is uploaded or stored: it is gone after a reload, and it is sent only when the user presses Generate.
 */
let photo: File | null = null;

/** The formats the generate page accepts. */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const getCarriedPhoto = () => photo;

export function setCarriedPhoto(next: File | null) {
  photo = next;
}
