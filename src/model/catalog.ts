export type CatalogItem = {
  id: string
  name: string
  w: number
  d: number
  h: number
  color: string
}

export const CATALOG: CatalogItem[] = [
  { id: 'bed', name: 'Bed', w: 6.5, d: 5, h: 2, color: '#c4a574' },
  { id: 'sofa', name: 'Sofa', w: 7, d: 3, h: 2.6, color: '#6d7c6a' },
  { id: 'dining', name: 'Dining table', w: 5, d: 3, h: 2.5, color: '#8a5a32' },
  { id: 'counter', name: 'Kitchen counter', w: 6, d: 2, h: 3, color: '#d9d3c5' },
  { id: 'wc', name: 'Bath WC', w: 1.5, d: 2.2, h: 2.4, color: '#eceae4' },
  { id: 'wardrobe', name: 'Wardrobe', w: 4, d: 2, h: 7, color: '#8a5a32' },
]
