// =====================================================================
// telemetry.h — 50 Hz state packets over the radio UART + a text command
// uplink ('A' arm, 'D' disarm, 'L' launch, 'X' abort, 'B' bench on/off).
// =====================================================================
#pragma once
#include <stdint.h>
#include "packets.h"

class Telemetry {
public:
  void begin(uint32_t baud = 115200);
  void setRateHz(float hz) { period_ms_ = (uint32_t)(1000.0f / hz); }
  /** Call every loop; sends when due. Returns true if a packet went out. */
  bool maybeSend(const Packet::State& p, uint32_t now_ms);
  /** Non-blocking uplink: returns 0 or the latest command character. */
  char pollCommand();
  uint32_t sent() const { return sent_; }
private:
  uint32_t period_ms_ = 20, last_ms_ = 0, sent_ = 0;
};
