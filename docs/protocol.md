# Active pairing contract

The authenticated implementation is now in `libraries/browser-pairing`, consumed
by the desktop and extension. See [native pairing](native-pairing.md). The material
below describes the earlier unconnected observation prototype only, not the active
Native Messaging boundary.

# Protocol foundation — not authenticated transport

`src/protocol/index.mjs` is a dependency-free codec prototype used by tests, not
wired to the extension worker or a desktop. It is not a pairing implementation.
The approved ADR describes the target design; this file describes implemented scope.

Exports: LIMITS, ProtocolError(code), validateMessage(value), encodeMessage(value),
decodeMessage(Uint8Array), SessionGuard and TransferReceiver.
`native-frame.mjs` exports frameMessage and NativeFrameDecoder.push/end.

Implemented messages:
- hello: protocolVersion=1, kind, requestId, clientId, 64-hex nonce, capabilities=['observe'].
- Bound envelope: protocolVersion, kind, requestId, connectionId, sessionId,
  conversationId, tabId, frameId, documentId, observationId, sequence, payload.
- Empty payload for observation.capture/cancel, session.disconnect and heartbeat.
- observation.result metadata: sha256, width, height, atomic=false,
  coverage={frameInteriors:false,closedShadowRoots:false}.
- error: one allowlisted sanitized code.
- action.request is always denied; unknown families are unsupported.

All identity strings are restricted to 1–128 ASCII identifier characters.
Unknown/missing fields fail. UTF-8 must decode strictly. Maximum encoded message
256 KiB. Native framing is 4-byte little-endian length followed by JSON on the
declared macOS arm64 target; incomplete bodies and oversized length fail closed.

SessionGuard({binding, now, expiresAt, authorized}) checks exact identity, monotonic
sequence and local deadline. **authorized is a trusted in-process input, not a
cryptographic credential.** Never expose it as a client-selectable wire field.
Authentication/nonces/signatures/handshake verification are not implemented.

TransferReceiver({id,bytes,sha256,binding,now,deadline}) receives ordered push calls
with {id,index,data,binding}, returning {ack:index}. Every chunk except the final
one must be exactly 128 KiB; the final one must match the remaining byte count.
One preallocated buffer caps allocation; 16 MiB maximum. finish(binding) verifies
SHA-256 and rejects incomplete/concurrent/cancelled hashing. cancel() clears the
buffer. The eventual sender still needs to enforce <=4 outstanding chunks and a
connection-wide aggregate budget; the receiver alone is not a transport.

Remaining before #2/#4 completion: two-sided pairing, crypto session binding,
capability negotiation, full screenshot/evidence/action schemas, shared library
extraction and actual consumers, native host/IPC/installer, Keychain, transport
backpressure/heartbeat/reconnect/cancellation integration.

Run `node --test tests/protocol/*.test.mjs`.
