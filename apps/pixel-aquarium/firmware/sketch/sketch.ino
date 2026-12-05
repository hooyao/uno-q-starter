#include <Arduino_LED_Matrix.h>
#include <Arduino_RouterBridge.h>
#include "aquarium.h"

Arduino_LED_Matrix matrix;
aquarium::Tank tank(0xA917u);
uint32_t lastTick;

bool aquarium_feed(int col, int row) { return tank.feed(col, row); }
bool aquarium_set_count(int count) { return tank.setCount(count); }
int aquarium_count() { return tank.count(); }

void renderTank() {
    uint32_t words[4];
    tank.frame(words);
    matrix.loadFrame(words);
}

void setup() {
    matrix.begin();
    renderTank();
    if (Bridge.begin()) {
        // RouterBridge dispatches safe callbacks between loop() calls.
        Bridge.provide_safe("aquarium_feed", aquarium_feed);
        Bridge.provide_safe("aquarium_set_count", aquarium_set_count);
        Bridge.provide_safe("aquarium_count", aquarium_count);
    }
    lastTick = millis();
}

void loop() {
    if (millis() - lastTick >= aquarium::TickMs) {
        lastTick += aquarium::TickMs;
        tank.tick();
        renderTank();
    }
}
