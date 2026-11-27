import { type CropView, type PhotoSize, clampView, cropRect, initialView, maxZoom, panView, renderCrop, ZOOM_STEP, zoomView } from "#lib/utils/iep-photo-crop.ts";

// What the frame that cuts a photo needs of whoever holds the photo being cut: the photo, the view of the frame over it, and the controls. The week of
// evidence of the IEP and every other place that takes a photo hold it alike.
export interface CropSurface {
  cropNatural: PhotoSize | null;
  cropView: CropView | null;
  cropUrl: string | null;
  attachError: string | null;
  readonly cropMaxZoom: number;
  readonly cropRect: ReturnType<typeof cropRect> | null;
  readonly canZoomIn: boolean;
  readonly canZoomOut: boolean;
  setZoom(zoom: number): void;
  zoomIn(): void;
  zoomOut(): void;
  pan(move: { dx: number; dy: number }, frameWidth: number): void;
}

// The cutting of one photo: which part stays, at what zoom. The photo is looked at and cut to the 4:3 of every photo before it is added.
export class PhotoCropState implements CropSurface {
  cropping = $state(false);
  cropSource = $state<File | null>(null);
  cropNatural = $state<PhotoSize | null>(null);
  cropView = $state<CropView | null>(null);
  cropUrl = $state<string | null>(null);
  attachError = $state<string | null>(null);
  busy = $state(false);

  open(file: File, size: PhotoSize) {
    this.cropSource = file;
    this.cropNatural = size;
    this.cropView = initialView(size);
    this.#forget();
    this.cropUrl = typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null;
    this.cropping = true;
  }

  close() {
    this.cropping = false;
    this.cropSource = null;
    this.cropNatural = null;
    this.cropView = null;
    this.#forget();
    this.cropUrl = null;
  }

  #forget() {
    if (this.cropUrl !== null && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(this.cropUrl);
  }

  get cropMaxZoom(): number {
    return this.cropNatural ? maxZoom(this.cropNatural) : 1;
  }

  get cropRect() {
    return this.cropNatural && this.cropView ? cropRect(this.cropNatural, this.cropView) : null;
  }

  get canZoomIn(): boolean {
    return !!this.cropView && this.cropView.zoom < this.cropMaxZoom;
  }

  get canZoomOut(): boolean {
    return !!this.cropView && this.cropView.zoom > 1;
  }

  setZoom(zoom: number) {
    if (this.cropNatural && this.cropView) this.cropView = zoomView(this.cropNatural, this.cropView, zoom);
  }

  zoomIn() {
    if (this.cropView) this.setZoom(this.cropView.zoom + ZOOM_STEP);
  }

  zoomOut() {
    if (this.cropView) this.setZoom(this.cropView.zoom - ZOOM_STEP);
  }

  pan(move: { dx: number; dy: number }, frameWidth: number) {
    if (this.cropNatural && this.cropView) this.cropView = panView(this.cropNatural, this.cropView, move, frameWidth);
  }

  // The part chosen, drawn at the one size every photo is saved at; the photo as it is where the browser cannot draw.
  async render(): Promise<File | null> {
    if (!this.cropSource || !this.cropNatural || !this.cropView) return null;
    const cut = await renderCrop(this.cropSource, cropRect(this.cropNatural, clampView(this.cropNatural, this.cropView)));
    return cut ?? this.cropSource;
  }
}
