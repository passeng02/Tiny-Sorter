#include <Servo.h>

Servo myServo;

void setup() {
  Serial.begin(9600);
  myServo.attach(9);   // Servo signal wire connected to pin 9
}

void loop() {

  if (Serial.available()) {

    String angleStr = Serial.readStringUntil('\n');
    int angle = angleStr.toInt();

    if (angle >= 0 && angle <= 180) {
      myServo.write(angle);

      Serial.print("Moved to: ");
      Serial.println(angle);
    }
  }
}