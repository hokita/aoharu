import { nextDeadline } from './deadline';
import { type HostedRoom, isHostOf } from './hosted';
import { authorize, type Refusal } from './hostedAuthorize';
import {
  applyAdvance,
  applyBuy,
  applyChoose,
  applyExam,
  applyPlay,
  applyRest,
  applySpin,
  claimSeat,
  createRoom,
  type Room,
  releaseSeat,
  startMatch,
} from './room';
import type { RoomAction } from './roomAction';
import { rollRoulette } from './state';

export interface ActEnv {
  readonly now: number;
  readonly random: () => number;
  readonly drawCode: () => string;
}

export type ActResult = { ok: true; room: HostedRoom | null } | { ok: false; refusal: Refusal };

function freshRoom(uid: string, code: string, now: number): HostedRoom {
  return {
    ...createRoom(),
    code,
    hostUid: uid,
    members: [uid],
    updatedAt: now,
    turnDeadline: null,
  };
}

function leave(room: HostedRoom, uid: string): HostedRoom | null {
  const members = room.members.filter((member) => member !== uid);
  const first = members[0];
  if (first === undefined) return null;
  const seated = room.phase === 'lobby' ? releaseSeat(room, uid) : room;
  return { ...room, ...seated, members, hostUid: room.hostUid === uid ? first : room.hostUid };
}

function membersSeated(room: HostedRoom): HostedRoom {
  const seated = (seat: number) => {
    const holder = room.seats[seat];
    return holder !== null && holder !== undefined && room.members.includes(holder);
  };
  return {
    ...room,
    seats: room.seats.map((holder, seat) => (seated(seat) ? holder : null)),
    names: room.names.map((name, seat) => (seated(seat) ? name : null)),
  };
}

function reset(room: HostedRoom, uid: string, now: number): HostedRoom {
  if (!isHostOf(room, uid)) return { ...freshRoom(uid, room.code, now), version: room.version };
  const lobby: HostedRoom = {
    ...room,
    phase: 'lobby',
    state: null,
    owners: [],
    turnDeadline: null,
  };
  return membersSeated(lobby);
}

function join(room: HostedRoom, uid: string, action: { seat: number; name: string }) {
  const members = room.members.includes(uid) ? room.members : [...room.members, uid];
  return { ...room, ...claimSeat(room, action.seat, uid, action.name), members };
}

function played(room: HostedRoom, action: RoomAction, random: () => number): Room {
  if (action.type === 'spin') {
    const roll = rollRoulette(random);
    const draw = random();
    return applySpin(room, { type: 'spin', roll, draw, nameDraw: random() });
  }
  if (action.type === 'advance') return applyAdvance(room);
  if (action.type === 'choose') return applyChoose(room, action.job);
  if (action.type === 'exam') return applyExam(room, rollRoulette(random));
  if (action.type === 'rest') return applyRest(room);
  if (action.type === 'buy') return applyBuy(room, random());
  if (action.type === 'play') return applyPlay(room, action);
  return room;
}

function transition(room: HostedRoom, uid: string, action: RoomAction, env: ActEnv): ActResult {
  if (action.type === 'join') return { ok: true, room: join(room, uid, action) };
  if (action.type === 'leave') return { ok: true, room: leave(room, uid) };
  if (action.type === 'reset') return { ok: true, room: reset(room, uid, env.now) };
  if (action.type === 'start') {
    const lobby = membersSeated(room);
    return { ok: true, room: { ...lobby, ...startMatch(lobby) } };
  }
  const next = played(room, action, env.random);
  if (next.state === room.state) return { ok: false, refusal: 'failed-precondition' };
  return { ok: true, room: { ...room, ...next } };
}

export function actOnRoom(
  room: HostedRoom | null,
  uid: string,
  action: RoomAction,
  env: ActEnv,
): ActResult {
  const refusal = authorize(room, uid, action, env.now);
  if (refusal !== null) return { ok: false, refusal };
  if (room === null) return { ok: true, room: freshRoom(uid, env.drawCode(), env.now) };
  const result = transition(room, uid, action, env);
  if (!result.ok || result.room === null) return result;
  return {
    ok: true,
    room: { ...result.room, turnDeadline: nextDeadline(room, result.room, env.now) },
  };
}
