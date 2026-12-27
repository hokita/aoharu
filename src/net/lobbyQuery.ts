import {
  type CollectionReference,
  limit,
  orderBy,
  type Query,
  query,
  where,
} from 'firebase/firestore';
import { LOBBY_IDLE_MS } from '../core/lobbyView';

const LOBBY_LIMIT = 20;

export function lobbyQuery(rooms: CollectionReference, now: number): Query {
  return query(
    rooms,
    where('updatedAt', '>', now - LOBBY_IDLE_MS),
    orderBy('updatedAt', 'desc'),
    limit(LOBBY_LIMIT),
  );
}
