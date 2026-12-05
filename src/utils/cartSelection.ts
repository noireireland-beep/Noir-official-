export type CartColorway = 'carbon' | 'blue-charcoal';

export interface CartSelectionItem {
  colorway: CartColorway;
  size: string;
  quantity: number;
}

export interface AddCartResult {
  nextItems: CartSelectionItem[];
  added: boolean;
  maxReached: boolean;
  totalCount: number;
  itemQuantity: number;
}

export const MAX_QUANTITY_PER_VARIANT = 5;

export function addCartVariantItem(
  items: CartSelectionItem[],
  colorway: CartColorway,
  size: string
): AddCartResult {
  if (size === 'S') {
    const totalCount = items.reduce((acc, item) => acc + item.quantity, 0);
    return {
      nextItems: items,
      added: false,
      maxReached: false,
      totalCount,
      itemQuantity: 0,
    };
  }

  const existing = items.find((i) => i.colorway === colorway && i.size === size);
  let nextItems: CartSelectionItem[];
  let maxReached = false;
  let itemQuantity = 1;

  if (existing) {
    if (existing.quantity >= MAX_QUANTITY_PER_VARIANT) {
      maxReached = true;
      itemQuantity = existing.quantity;
      nextItems = items;
    } else {
      itemQuantity = existing.quantity + 1;
      nextItems = items.map((i) =>
        i.colorway === colorway && i.size === size
          ? { ...i, quantity: itemQuantity }
          : i
      );
    }
  } else {
    nextItems = [...items, { colorway, size, quantity: 1 }];
  }

  const totalCount = nextItems.reduce((acc, item) => acc + item.quantity, 0);

  return {
    nextItems,
    added: true,
    maxReached,
    totalCount,
    itemQuantity,
  };
}
