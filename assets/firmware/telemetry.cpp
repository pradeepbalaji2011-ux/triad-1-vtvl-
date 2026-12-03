// telemetry.cpp — Serial1 to the radio modem.
#include "telemetry.h"
#include <Arduino.h>

void Telemetry::begin(uint32_t baud) {
  Serial1.begin(baud);
  last_ms_ = 0;
}

bool Telemetry::maybeSend(const Packet::State& p, uint32_t now_ms) {
  if (now_ms - last_ms_ < period_ms_) return false;
  last_ms_ = now_ms;
  Packet::State copy = p;
  Packet::finalize(copy);
  Serial1.write(reinterpret_cast<const uint8_t*>(&copy), sizeof(copy));
  ++sent_;
  return true;
}

char Telemetry::pollCommand() {
  while (Serial1.available()) {
    const char c = (char)Serial1.read();
    switch (c) {
      case 'A': case 'D': case 'L': case 'X': case 'B': case 'b': return c;
      default: break;   // ignore line endings / noise
    }
  }
  return 0;
}
