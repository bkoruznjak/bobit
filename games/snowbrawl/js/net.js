import { PEER_PREFIX, HEARTBEAT_INTERVAL_MS } from './config.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 4) {
    let code = '';
    for (let i = 0; i < length; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return code;
}

export class ObserverNetwork {
    constructor(callbacks) {
        this.callbacks = callbacks;
        this.peer = null;
        this.roomCode = '';
        this.connections = new Map(); // peerId -> DataConnection
        this.pingTimer = null;
    }

    start(preferredCode = null) {
        this.roomCode = (preferredCode || generateRoomCode()).toUpperCase();
        const peerId = PEER_PREFIX + this.roomCode;

        if (typeof window.Peer === 'undefined') {
            this.callbacks.onError?.('PeerJS failed to load. Check your internet connection.');
            return;
        }

        this.peer = new window.Peer(peerId, { debug: 1 });

        this.peer.on('open', () => {
            if (!this.pingTimer) {
                this.pingTimer = setInterval(() => {
                    const now = Date.now();
                    for (const [pid, conn] of this.connections.entries()) {
                        if (conn && conn.open) {
                            try {
                                conn.send({ type: 'ping', t: now });
                            } catch {
                                this.connections.delete(pid);
                                this.callbacks.onPlayerDisconnected?.(pid);
                            }
                        } else {
                            this.connections.delete(pid);
                            this.callbacks.onPlayerDisconnected?.(pid);
                        }
                    }
                }, HEARTBEAT_INTERVAL_MS);
            }
            this.callbacks.onReady?.(this.roomCode);
        });

        this.peer.on('connection', (conn) => {
            conn.on('open', () => {
                this.connections.set(conn.peer, conn);
                this.callbacks.onPlayerConnected?.(conn.peer, conn);
            });

            conn.on('data', (data) => {
                this.callbacks.onMessage?.(conn.peer, data);
            });

            conn.on('close', () => {
                this.connections.delete(conn.peer);
                this.callbacks.onPlayerDisconnected?.(conn.peer);
            });

            conn.on('error', () => {
                this.connections.delete(conn.peer);
                this.callbacks.onPlayerDisconnected?.(conn.peer);
            });
        });

        this.peer.on('error', (err) => {
            if (err.type === 'unavailable-id') {
                // Retry with a fresh room code
                this.peer.destroy();
                this.start();
                return;
            }
            this.callbacks.onError?.(err.message || 'Connection error');
        });
    }

    sendTo(peerId, payload) {
        const conn = this.connections.get(peerId);
        if (conn && conn.open) {
            conn.send(payload);
        }
    }

    broadcast(payload) {
        for (const conn of this.connections.values()) {
            if (conn.open) {
                conn.send(payload);
            }
        }
    }

    destroy() {
        if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
        }
        for (const conn of this.connections.values()) {
            conn.close();
        }
        this.connections.clear();
        if (this.peer) {
            this.peer.destroy();
            this.peer = null;
        }
    }
}

export class PlayerNetwork {
    constructor(callbacks) {
        this.callbacks = callbacks;
        this.peer = null;
        this.conn = null;
    }

    connect(roomCode, playerName) {
        if (typeof window.Peer === 'undefined') {
            this.callbacks.onError?.('PeerJS failed to load. Check your internet connection.');
            return;
        }

        const cleanCode = roomCode.trim().toUpperCase();
        const targetId = PEER_PREFIX + cleanCode;

        this.peer = new window.Peer(undefined, { debug: 1 });

        this.peer.on('open', () => {
            this.conn = this.peer.connect(targetId, { reliable: true });

            this.conn.on('open', () => {
                this.conn.send({
                    type: 'hello',
                    name: playerName.trim().slice(0, 16) || 'Snowballer'
                });
                this.callbacks.onConnected?.();
            });

            this.conn.on('data', (data) => {
                if (data && data.type === 'ping') {
                    this.send({ type: 'pong', t: data.t });
                    return;
                }
                this.callbacks.onMessage?.(data);
            });

            this.conn.on('close', () => {
                this.callbacks.onDisconnected?.();
            });

            this.conn.on('error', (err) => {
                this.callbacks.onError?.(err.message || 'Lost connection to TV');
            });
        });

        this.peer.on('error', (err) => {
            if (err.type === 'peer-unavailable') {
                this.callbacks.onError?.(`Room "${cleanCode}" not found. Check the code on the TV.`);
            } else {
                this.callbacks.onError?.(err.message || 'Could not connect');
            }
        });
    }

    send(payload) {
        if (this.conn && this.conn.open) {
            this.conn.send(payload);
        }
    }

    destroy() {
        if (this.conn) {
            this.conn.close();
            this.conn = null;
        }
        if (this.peer) {
            this.peer.destroy();
            this.peer = null;
        }
    }
}
