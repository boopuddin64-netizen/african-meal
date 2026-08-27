import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy 
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Order, OrderStatus } from '../types';

export const ORDERS_COLLECTION = 'orders';

/**
 * Creates a new order in Firestore with initial state 'payment_pending'.
 */
export async function createOrderInFirestore(order: Order): Promise<string> {
  const ref = doc(db, ORDERS_COLLECTION, order.id);
  await setDoc(ref, {
    ...order,
    status: order.status || 'payment_pending',
    paymentStatus: order.paymentStatus || 'pending',
    createdAt: order.createdAt || new Date().toISOString()
  });
  return order.id;
}

/**
 * Updates order state in Firestore.
 */
export async function updateOrderStatusInFirestore(
  orderId: string, 
  newStatus: OrderStatus, 
  extraUpdates?: Partial<Order>
): Promise<void> {
  const ref = doc(db, ORDERS_COLLECTION, orderId);
  await updateDoc(ref, {
    status: newStatus,
    ...extraUpdates
  });
}

/**
 * Real-time listener for user orders or restaurant/courier portal orders.
 */
export function subscribeToOrders(
  userId: string, 
  role: 'customer' | 'restaurant_staff' | 'courier' | 'admin', 
  restaurantId?: string,
  callback?: (orders: Order[]) => void
) {
  const col = collection(db, ORDERS_COLLECTION);
  let q = query(col);

  if (role === 'customer') {
    q = query(col, where('userId', '==', userId));
  } else if (role === 'restaurant_staff' && restaurantId) {
    q = query(col, where('restaurantId', '==', restaurantId));
  }

  return onSnapshot(q, (snapshot) => {
    const list: Order[] = [];
    snapshot.forEach((d) => {
      list.push({ id: d.id, ...d.data() } as Order);
    });
    // Sort client-side by createdAt descending
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (callback) callback(list);
  }, (err) => {
    console.error('Error in orders snapshot:', err);
  });
}
