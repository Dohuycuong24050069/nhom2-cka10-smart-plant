#include <Wire.h>
#include <WiFi.h>
#include <WiFiMulti.h>
#include <HTTPClient.h>
#include <Adafruit_AHTX0.h>
#include <BH1750.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include "driver/gpio.h"
#include "config.h"

// ============================================================
// DOI TUONG CAM BIEN & MAN HINH
// ============================================================
Adafruit_AHTX0 aht;
BH1750 lightMeter(0x23);
Adafruit_SSD1306 display(OLED_WIDTH, OLED_HEIGHT, &Wire, -1);

bool hasAHT20  = false;
bool hasBH1750 = false;
bool hasOLED   = false;
int  activeSdaPin = -1;
int  activeSclPin = -1;
unsigned long lastI2cRetryMs = 0;

// ============================================================
// CHE DO HOAT DONG
// ============================================================
enum RunMode {
  MODE_OFFLINE_AUTO = 0,  // Tu dong chay doc lap khong can mang
  MODE_UART_CONTROL = 1,  // Nhan lenh dieu khien tu Python qua UART 115200
  MODE_ALL_OFF      = 2   // Nhan nut BOOT (GPIO0) hoac lenh ALL_OFF -> tat het
};

// Mac dinh khoi dong o che do MANUAL (UART) tat het bom de khong tu bom nuoc khi moi cap nguon/mo web
RunMode currentMode = MODE_UART_CONTROL;

// ============================================================
// DU LIEU CAM BIEN & TRANG THAI DONG CO
// ============================================================
struct SensorData {
  float tempC     = 0.0f;
  float humidPct  = 0.0f;
  float lux       = 0.0f;
  int   soilAdc   = 0;
  int   soilPct   = 0;
};

SensorData sensorData;
uint8_t fanPwm   = 0;
uint8_t pumpPwm  = 0;
uint8_t pump2Pwm = 0;  // May bom 1 mo rong (L298N #2: ENA=11, IN1=10, IN2=9)
uint8_t pump3Pwm = 0;  // May bom 2 mo rong (L298N #2: ENB=47, IN3=45, IN4=48)
bool buzzerOn    = false;
String cropType  = "OT";  // Chi su dung Cay Ot (Capsicum)

// Wi-Fi Multi & hang doi lenh HTTP (chay tren Core 0 khong bao gio gay lag Core 1)
WiFiMulti wifiMulti;
portMUX_TYPE httpCmdMux = portMUX_INITIALIZER_UNLOCKED;
String pendingHttpCmds[12];
int pendingHttpCmdCount = 0;
String activeWifiIp = "";
String activeWifiSsid = "";

unsigned long lastSensorMs = 0;
unsigned long lastOledMs   = 0;
bool oledBlink             = false;

// Chong doi nut BOOT (GPIO0)
bool lastBootState = HIGH;
unsigned long lastBootDebounceMs = 0;
const unsigned long DEBOUNCE_MS = 50;

// ============================================================
// HAM HO TRO PWM (TUONG THICH ESP32 CORE 2.x VA 3.x)
// ============================================================
void setupMotorsPWM() {
  pinMode(PIN_FAN_IN1, OUTPUT);
  pinMode(PIN_FAN_IN2, OUTPUT);
  pinMode(PIN_PUMP_IN3, OUTPUT);
  pinMode(PIN_PUMP_IN4, OUTPUT);
  pinMode(PIN_PUMP2_IN1, OUTPUT);
  pinMode(PIN_PUMP2_IN2, OUTPUT);
  pinMode(PIN_PUMP3_IN3, OUTPUT);
  pinMode(PIN_PUMP3_IN4, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_BUZZER_NEG, OUTPUT);

#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  ledcAttach(PIN_FAN_ENA, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttach(PIN_PUMP_ENB, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttach(PIN_PUMP2_ENA, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttach(PIN_PUMP3_ENB, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttach(PIN_BUZZER, BUZZER_FREQ_HZ, PWM_RES_BITS);
  ledcAttach(PIN_BUZZER_NEG, BUZZER_FREQ_HZ, PWM_RES_BITS);
#else
  ledcSetup(PWM_CH_FAN, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(PIN_FAN_ENA, PWM_CH_FAN);
  ledcSetup(PWM_CH_PUMP, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(PIN_PUMP_ENB, PWM_CH_PUMP);
  ledcSetup(PWM_CH_PUMP2, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(PIN_PUMP2_ENA, PWM_CH_PUMP2);
  ledcSetup(PWM_CH_PUMP3, PWM_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(PIN_PUMP3_ENB, PWM_CH_PUMP3);
  ledcSetup(PWM_CH_BUZZER, BUZZER_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(PIN_BUZZER, PWM_CH_BUZZER);
  ledcSetup(PWM_CH_BUZZER_NEG, BUZZER_FREQ_HZ, PWM_RES_BITS);
  ledcAttachPin(PIN_BUZZER_NEG, PWM_CH_BUZZER_NEG);
#endif
  // Cap dong ra toi da (~40mA) tren ca 2 chan cau H (GPIO21 & GPIO14) -> 6.6V peak-to-peak
  gpio_set_drive_capability((gpio_num_t)PIN_BUZZER, GPIO_DRIVE_CAP_3);
  gpio_set_drive_capability((gpio_num_t)PIN_BUZZER_NEG, GPIO_DRIVE_CAP_3);
}

void writePwmPin(uint8_t pin, uint8_t ch, uint8_t duty) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  (void)ch;
  ledcWrite(pin, duty);
#else
  (void)pin;
  ledcWrite(ch, duty);
#endif
}

// ============================================================
// DIEU KHIEN QUAT & BOM (L298N)
// ============================================================
void setFanSpeed(uint8_t pwm) {
  fanPwm = pwm;
  if (pwm == 0) {
    digitalWrite(PIN_FAN_IN1, LOW);
    digitalWrite(PIN_FAN_IN2, LOW);
  } else {
    digitalWrite(PIN_FAN_IN1, HIGH);
    digitalWrite(PIN_FAN_IN2, LOW);
  }
  writePwmPin(PIN_FAN_ENA, PWM_CH_FAN, fanPwm);
}

void setPumpSpeed(uint8_t pwm) {
  pumpPwm = pwm;
  if (pwm == 0) {
    digitalWrite(PIN_PUMP_IN3, LOW);
    digitalWrite(PIN_PUMP_IN4, LOW);
  } else {
    digitalWrite(PIN_PUMP_IN3, HIGH);
    digitalWrite(PIN_PUMP_IN4, LOW);
  }
  writePwmPin(PIN_PUMP_ENB, PWM_CH_PUMP, pumpPwm);
}

bool initOrRecoverI2C();
bool i2cPausedForPump2 = false;

void setPump2Speed(uint8_t pwm) {
  pump2Pwm = pwm;
  if (pwm == 0) {
    writePwmPin(PIN_PUMP2_ENA, PWM_CH_PUMP2, 0);
    digitalWrite(PIN_PUMP2_IN1, LOW);
    // Neu GPIO9 dang lam xung nhip I2C SCL (Mo hinh 2), KHONG goi digitalWrite(9) de giu song I2C!
    if (activeSclPin != PIN_PUMP2_IN2) {
      digitalWrite(PIN_PUMP2_IN2, LOW);
    }
    if (i2cPausedForPump2) {
      i2cPausedForPump2 = false;
      initOrRecoverI2C();
    }
  } else {
    if (activeSclPin == PIN_PUMP2_IN2) {
      Wire.end();
      activeSclPin = -1;
      hasAHT20 = false;
      hasBH1750 = false;
      hasOLED = false;
      i2cPausedForPump2 = true;
      pinMode(PIN_PUMP2_IN2, OUTPUT);
    }
    digitalWrite(PIN_PUMP2_IN1, HIGH);
    digitalWrite(PIN_PUMP2_IN2, LOW);
    writePwmPin(PIN_PUMP2_ENA, PWM_CH_PUMP2, pump2Pwm);
  }
}

void setPump3Speed(uint8_t pwm) {
  pump3Pwm = pwm;
  if (pwm == 0) {
    digitalWrite(PIN_PUMP3_IN3, LOW);
    digitalWrite(PIN_PUMP3_IN4, LOW);
  } else {
    digitalWrite(PIN_PUMP3_IN3, HIGH);
    digitalWrite(PIN_PUMP3_IN4, LOW);
  }
  writePwmPin(PIN_PUMP3_ENB, PWM_CH_PUMP3, pump3Pwm);
}

enum BuzzerDriveMode {
  BUZZER_DRIVE_SIREN = 0,  // Cau H 6.6V p-p cong huong kep 2048 Hz / 2730 Hz (to nhat cho coi Passive)
  BUZZER_DRIVE_DC    = 1,  // 100% DC 3.3V lien tuc khong ngat (to nhat cho coi Active)
  BUZZER_DRIVE_PIEZO = 2   // Cau H 6.6V p-p 4000 Hz (cho coi Piezo gom)
};

BuzzerDriveMode buzzerMode = BUZZER_DRIVE_SIREN;
unsigned long buzzerStartMs = 0;
uint32_t currentBuzzerToneHz = 0;

void setBuzzerNegInvert(bool inv) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  ledcOutputInvert(PIN_BUZZER_NEG, inv);
#else
  (void)inv;
#endif
}

void setBuzzerFreq(uint32_t freqHz) {
  if (currentBuzzerToneHz == freqHz) return;
  currentBuzzerToneHz = freqHz;
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  ledcChangeFrequency(PIN_BUZZER, freqHz, PWM_RES_BITS);
#else
  ledcChangeFrequency(PWM_CH_BUZZER, freqHz, PWM_RES_BITS);
#endif
}

void applyBuzzerOutput(uint32_t freqHz, bool pushPullAc) {
  gpio_set_drive_capability((gpio_num_t)PIN_BUZZER, GPIO_DRIVE_CAP_3);
  gpio_set_drive_capability((gpio_num_t)PIN_BUZZER_NEG, GPIO_DRIVE_CAP_3);
  if (!pushPullAc) {
    // Active DC 100%: GPIO21 = 3.3V (40mA), GPIO14 = 0V (40mA)
    setBuzzerNegInvert(false);
    writePwmPin(PIN_BUZZER_NEG, PWM_CH_BUZZER_NEG, 0);
    writePwmPin(PIN_BUZZER, PWM_CH_BUZZER, 255);
  } else {
    // Push-Pull H-Bridge 180 do: bien do 6.6V peak-to-peak (cong suat gap 4 lan)
    setBuzzerFreq(freqHz);
    writePwmPin(PIN_BUZZER, PWM_CH_BUZZER, 128);
    writePwmPin(PIN_BUZZER_NEG, PWM_CH_BUZZER_NEG, 128);
    setBuzzerNegInvert(true);
  }
}

void setBuzzer(bool on) {
  buzzerOn = on;
  if (on) {
    buzzerStartMs = millis();
    currentBuzzerToneHz = 0;
    if (buzzerMode == BUZZER_DRIVE_DC) {
      applyBuzzerOutput(2048, false);
    } else if (buzzerMode == BUZZER_DRIVE_PIEZO) {
      applyBuzzerOutput(4000, true);
    } else {
      applyBuzzerOutput(2048, true);
    }
  } else {
    setBuzzerNegInvert(false);
    writePwmPin(PIN_BUZZER, PWM_CH_BUZZER, 0);
    writePwmPin(PIN_BUZZER_NEG, PWM_CH_BUZZER_NEG, 0);
  }
}

void updateBuzzerAlarm(unsigned long now) {
  if (!buzzerOn) return;
  if (buzzerMode == BUZZER_DRIVE_DC) {
    // Coi Active: giu 100% DC lien tuc khong bam xung de khong bi sut ap
    return;
  }
  if (buzzerMode == BUZZER_DRIVE_PIEZO) {
    unsigned long phase = (now - buzzerStartMs) % 600;
    applyBuzzerOutput(phase < 300 ? 4000 : 3500, true);
    return;
  }
  // Coi Passive / Siren: giu on dinh 300ms tai dinh cong huong 2048 Hz va 300ms tai 2730 Hz
  // de mang coi dat bien do cong huong co hoc cuc dai (85-90 dB voi cau H 6.6V p-p)
  unsigned long phase = (now - buzzerStartMs) % 600;
  uint32_t targetHz = (phase < 300) ? 2048 : 2730;
  if (currentBuzzerToneHz != targetHz) {
    applyBuzzerOutput(targetHz, true);
  }
}

void allOff() {
  setFanSpeed(0);
  setPumpSpeed(0);
  setPump2Speed(0);
  setPump3Speed(0);
  setBuzzer(false);
}

// ============================================================
// DOC CAM BIEN
// ============================================================
int readSoilPercent(int &rawAdc) {
  // Mo hinh 2 dung GPIO18 (ADC2_CH7): loc bo mau 0 neu trung thoi diem Wi-Fi chiem ADC2
  long validSum = 0;
  int validCount = 0;
  long allSum = 0;
  for (int i = 0; i < 12; i++) {
    int v = analogRead(PIN_SOIL_AO);
    allSum += v;
    if (v > 50) {
      validSum += v;
      validCount++;
    }
    delay(2);
  }

  if (validCount > 0) {
    rawAdc = (int)(validSum / validCount);
  } else {
    rawAdc = (int)(allSum / 12);
  }

  // Neu chan AO chua cam day (dien ap ~ 0V, ADC < 80) -> bao 0% thay vi 100% ao
  if (rawAdc < 80) {
    return 0;
  }

  // Dat cang uot -> ADC cang nho
  int pct = map(rawAdc, SOIL_ADC_DRY, SOIL_ADC_WET, 0, 100);
  return constrain(pct, 0, 100);
}

void readAllSensors() {
  if (hasAHT20 && !i2cPausedForPump2 && activeSclPin >= 0) {
    sensors_event_t humidity, temp;
    if (aht.getEvent(&humidity, &temp)) {
      sensorData.tempC    = temp.temperature;
      sensorData.humidPct = humidity.relative_humidity;
    }
  }

  if (hasBH1750 && !i2cPausedForPump2 && activeSclPin >= 0) {
    float luxVal = lightMeter.readLightLevel();
    if (luxVal >= 0.0f) {
      sensorData.lux = luxVal;
    }
  }

  sensorData.soilPct = readSoilPercent(sensorData.soilAdc);
}

// ============================================================
// HAM CHAY KHONG CAN MANG (OFFLINE AUTONOMOUS MODE)
// Tu dong dieu khien bom va quat dua tren nguong cam bien
// ============================================================
void runOfflineAuto() {
  // 1. Dieu khien BOM theo do am dat (co hysteresis tranh bat/tat lien tuc)
  if (sensorData.soilPct <= OFFLINE_SOIL_ON_PCT) {
    setPumpSpeed(OFFLINE_PUMP_PWM);
  } else if (sensorData.soilPct >= OFFLINE_SOIL_OFF_PCT) {
    setPumpSpeed(0);
  }

  // 2. Dieu khien QUAT theo nhiet do va do am khong khi
  if (hasAHT20) {
    if (sensorData.tempC >= 34.0f) {
      setFanSpeed(OFFLINE_FAN_PWM_HIGH);
    } else if (sensorData.tempC >= OFFLINE_TEMP_ON_C || sensorData.humidPct >= OFFLINE_HUMID_ON_PCT) {
      setFanSpeed(OFFLINE_FAN_PWM_LOW);
    } else if (sensorData.tempC <= OFFLINE_TEMP_OFF_C && sensorData.humidPct <= OFFLINE_HUMID_OFF_PCT) {
      setFanSpeed(0);
    }
  }
}

// ============================================================
// KIEM TRA NUT BOOT (GPIO0) -> NHAN = ALL OFF / RESUME OFFLINE
// ============================================================
void checkBootButton() {
  bool reading = digitalRead(PIN_BTN_BOOT);
  if (reading != lastBootState) {
    lastBootDebounceMs = millis();
  }

  if ((millis() - lastBootDebounceMs) > DEBOUNCE_MS) {
    static bool pressedHandled = false;
    if (reading == LOW && !pressedHandled) {
      pressedHandled = true;
      if (currentMode != MODE_ALL_OFF) {
        currentMode = MODE_ALL_OFF;
        allOff();
        Serial.println("{\"event\":\"BOOT_ALL_OFF\"}");
      } else {
        // Nhan lan nua de quay lai che do chay khong can mang
        currentMode = MODE_OFFLINE_AUTO;
        Serial.println("{\"event\":\"RESUME_OFFLINE_AUTO\"}");
      }
    } else if (reading == HIGH) {
      pressedHandled = false;
    }
  }
  lastBootState = reading;
}

// ============================================================
// GIAO TIEP UART 115200 VOI CHUONG TRINH PYTHON
// Lenh ho tro:
//   AUTO        -> Chuyen ve che do Offline Auto (khong can mang/PC)
//   MANUAL      -> Chuyen sang che do nhan lenh tu Python
//   ALL_OFF     -> Tat het quat & bom
//   FAN:<0-255> -> Dat toc do quat (tu dong vao che do UART)
//   PUMP:<0-255>-> Dat toc do bom (tu dong vao che do UART)
// ============================================================
uint8_t parseMotorValue(String arg, uint8_t defaultOnPwm = 220) {
  arg.trim();
  if (arg == "ON" || arg == "1") return defaultOnPwm;
  if (arg == "OFF" || arg == "0") return 0;
  return (uint8_t)constrain(arg.toInt(), 0, 255);
}

void processCommand(String cmd) {
  cmd.trim();
  cmd.toUpperCase();
  if (cmd.length() == 0) return;

  if (cmd == "ALL_OFF") {
    currentMode = MODE_ALL_OFF;
    allOff();
  } else if (cmd == "AUTO") {
    currentMode = MODE_OFFLINE_AUTO;
  } else if (cmd == "MANUAL") {
    currentMode = MODE_UART_CONTROL;
  } else if (cmd.startsWith("FAN:")) {
    currentMode = MODE_UART_CONTROL;
    setFanSpeed(parseMotorValue(cmd.substring(4), 220));
  } else if (cmd.startsWith("PUMP:")) {
    currentMode = MODE_UART_CONTROL;
    setPumpSpeed(parseMotorValue(cmd.substring(5), 220));
  } else if (cmd.startsWith("PUMP2:") || cmd.startsWith("M1:")) {
    currentMode = MODE_UART_CONTROL;
    String arg = cmd.startsWith("PUMP2:") ? cmd.substring(6) : cmd.substring(3);
    setPump2Speed(parseMotorValue(arg, 220));
  } else if (cmd.startsWith("PUMP3:") || cmd.startsWith("M2:")) {
    currentMode = MODE_UART_CONTROL;
    String arg = cmd.startsWith("PUMP3:") ? cmd.substring(6) : cmd.substring(3);
    setPump3Speed(parseMotorValue(arg, 220));
  } else if (cmd.startsWith("BUZZER:")) {
    currentMode = MODE_UART_CONTROL;
    String bArg = cmd.substring(7);
    bArg.trim();
    if (bArg == "DC" || bArg == "ACTIVE") {
      buzzerMode = BUZZER_DRIVE_DC;
      setBuzzer(true);
    } else if (bArg == "SIREN" || bArg == "PASSIVE" || bArg == "2048") {
      buzzerMode = BUZZER_DRIVE_SIREN;
      setBuzzer(true);
    } else if (bArg == "PIEZO" || bArg == "4000") {
      buzzerMode = BUZZER_DRIVE_PIEZO;
      setBuzzer(true);
    } else {
      setBuzzer(bArg.toInt() > 0 || bArg == "ON");
    }
  } else if (cmd.startsWith("CROP:")) {
    cropType = "OT";
  }
}

void enqueueHttpCommand(const String &cmd) {
  String clean = cmd;
  clean.trim();
  if (clean.length() == 0) return;
  portENTER_CRITICAL(&httpCmdMux);
  if (pendingHttpCmdCount < 12) {
    pendingHttpCmds[pendingHttpCmdCount++] = clean;
  }
  portEXIT_CRITICAL(&httpCmdMux);
}

void handlePendingHttpCommands() {
  while (true) {
    String nextCmd = "";
    portENTER_CRITICAL(&httpCmdMux);
    if (pendingHttpCmdCount > 0) {
      nextCmd = pendingHttpCmds[0];
      for (int i = 1; i < pendingHttpCmdCount; i++) {
        pendingHttpCmds[i - 1] = pendingHttpCmds[i];
      }
      pendingHttpCmdCount--;
    }
    portEXIT_CRITICAL(&httpCmdMux);
    if (nextCmd.length() == 0) break;
    processCommand(nextCmd);
  }
}

void handleSerialCommand() {
  Stream* activeSer = nullptr;
  if (Serial.available()) activeSer = &Serial;
#if defined(ARDUINO_USB_CDC_ON_BOOT) && (ARDUINO_USB_CDC_ON_BOOT == 1)
  else if (Serial0.available()) activeSer = &Serial0;
#endif
  if (!activeSer) return;
  processCommand(activeSer->readStringUntil('\n'));
}

void buildTelemetryJson(char* buf, size_t len) {
  const char* modeStr = (currentMode == MODE_OFFLINE_AUTO) ? "OFFLINE"
                      : (currentMode == MODE_UART_CONTROL) ? "UART"
                                                           : "ALL_OFF";
  snprintf(buf, len,
    "{\"mode\":\"%s\",\"crop\":\"%s\",\"temp\":%.1f,\"humid\":%.1f,\"lux\":%.1f,\"soil_adc\":%d,\"soil_pct\":%d,\"fan_pwm\":%u,\"pump_pwm\":%u,\"pump2\":%u,\"pump3\":%u,\"buzzer\":%d,\"i2c_scl\":%d,\"wifi_ip\":\"%s\"}",
    modeStr, cropType.c_str(), sensorData.tempC, sensorData.humidPct, sensorData.lux,
    sensorData.soilAdc, sensorData.soilPct, fanPwm, pumpPwm,
    pump2Pwm, pump3Pwm, buzzerOn ? 1 : 0, activeSclPin, activeWifiIp.c_str());
}

void sendTelemetryUART() {
  char buf[320];
  buildTelemetryJson(buf, sizeof(buf));
  Serial.println(buf);
#if defined(ARDUINO_USB_CDC_ON_BOOT) && (ARDUINO_USB_CDC_ON_BOOT == 1)
  Serial0.println(buf);
#endif
}

void wifiHttpTask(void* pvParameters) {
  (void)pvParameters;
  WiFi.mode(WIFI_STA);
  wifiMulti.addAP(WIFI_SSID, WIFI_PASSWORD);
  wifiMulti.addAP("Fablab 2.4G", "Fira@2024");
  wifiMulti.addAP("BDU - DS Lab 2.4 GHZ", "Fira@2024");
  wifiMulti.addAP("BDU - Smart Lab 2.4 GHZ", "Fira@2024");
  wifiMulti.addAP("SteamLab 2.4G", "Fira@2025");
  wifiMulti.addAP("SteamLab", "Fira@2025");
  wifiMulti.addAP("SteamLab 5G", "Fira@2025");
  wifiMulti.addAP("SmartGarden123", "12345678");

  for (;;) {
    if (wifiMulti.run(5000) == WL_CONNECTED) {
      activeWifiIp = WiFi.localIP().toString();
      activeWifiSsid = WiFi.SSID();

      char buf[320];
      buildTelemetryJson(buf, sizeof(buf));

      HTTPClient http;
      http.setConnectTimeout(1500);
      http.setTimeout(1500);
      if (http.begin(BACKEND_URL)) {
        http.addHeader("Content-Type", "application/json");
        int code = http.POST((uint8_t*)buf, strlen(buf));
        if (code == 200) {
          String resp = http.getString();
          int idx = resp.indexOf("\"commands\":[");
          if (idx >= 0) {
            int start = idx + 12;
            int end = resp.indexOf("]", start);
            if (end > start) {
              String arr = resp.substring(start, end);
              int pos = 0;
              while (pos < (int)arr.length()) {
                int q1 = arr.indexOf('"', pos);
                if (q1 < 0) break;
                int q2 = arr.indexOf('"', q1 + 1);
                if (q2 < 0) break;
                enqueueHttpCommand(arr.substring(q1 + 1, q2));
                pos = q2 + 1;
              }
            }
          }
        }
        http.end();
      }
      vTaskDelay(pdMS_TO_TICKS(1000));
    } else {
      activeWifiIp = "";
      activeWifiSsid = "";
      vTaskDelay(pdMS_TO_TICKS(2000));
    }
  }
}

// ============================================================
// HIEN THI MAN HINH OLED SSD1306 (0x3C)
// ============================================================
void updateOLED() {
  if (!hasOLED || i2cPausedForPump2 || activeSclPin < 0) return;
  oledBlink = !oledBlink;

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  // Dong 1: Che do + Ten cay (AUTO/MANUAL/ALL OFF | CAY OT)
  display.setCursor(0, 0);
  if (currentMode == MODE_OFFLINE_AUTO) display.print("AUTO");
  else if (currentMode == MODE_UART_CONTROL) display.print("MANUAL");
  else display.print("ALL OFF");
  display.print(" | CAY OT");

  // Dong 2: Nhiet do & Do am KK
  display.setCursor(0, 14);
  if (hasAHT20) {
    display.print("T:");
    display.print(sensorData.tempC, 1);
    display.print("C  H:");
    display.print(sensorData.humidPct, 0);
    display.print("%");
  } else {
    display.print("AHT20: N/A");
  }

  // Dong 3: Anh sang
  display.setCursor(0, 26);
  if (hasBH1750) {
    display.print("Light: ");
    display.print(sensorData.lux, 0);
    display.print(" lx");
  } else {
    display.print("BH1750: N/A");
  }

  // Dong 4: Do am dat
  display.setCursor(0, 38);
  display.print("Soil: ");
  display.print(sensorData.soilPct);
  display.print("% (");
  display.print(sensorData.soilAdc);
  display.print(")");

  // Dong 5: Trang thai Quat & Bom (icon nhap nhay khi chay)
  display.setCursor(0, 52);
  display.print(fanPwm > 0 ? (oledBlink ? "[F*] " : "[F ] ") : "F:");
  display.print(fanPwm);
  display.print(" ");
  display.print(pumpPwm > 0 ? (oledBlink ? "[P*] " : "[P ] ") : "P:");
  display.print(pumpPwm);

  display.display();
}

bool probeAnyI2CSensor() {
  const uint8_t addrs[] = {0x38, 0x23, 0x3C};
  for (size_t i = 0; i < sizeof(addrs); i++) {
    Wire.beginTransmission(addrs[i]);
    if (Wire.endTransmission() == 0) return true;
  }
  return false;
}

bool initOrRecoverI2C() {
  const int pairs[][2] = {
    {8, 9},   // Mo hinh 2 & Mo hinh 1 chuan: SDA=GPIO8, SCL=GPIO9
    {8, 13},  // Truong hop doi SCL sang GPIO13
    {8, 12},
    {8, 3},
    {8, 1},
    {8, 2},
    {8, 42},
    {8, 41},
    {13, 8}
  };

  for (size_t i = 0; i < sizeof(pairs) / sizeof(pairs[0]); i++) {
    int sda = pairs[i][0];
    int scl = pairs[i][1];
    // Tuyet doi khong cham vao chan ADC do am dat (GPIO18 tren MH2 hoac GPIO7 tren MH1)
    if (sda == PIN_SOIL_AO || scl == PIN_SOIL_AO) continue;
    if (scl == PIN_PUMP2_IN2 && pump2Pwm > 0) continue;

    Wire.end();
    Wire.begin(sda, scl, 100000);
    Wire.setTimeOut(30);
    delay(5);

    if (probeAnyI2CSensor()) {
      activeSdaPin = sda;
      activeSclPin = scl;
      hasAHT20  = aht.begin(&Wire);
      hasBH1750 = lightMeter.begin(BH1750::CONTINUOUS_HIGH_RES_MODE, 0x23, &Wire);
      if (!hasOLED) {
        hasOLED = display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDR);
      }
      return (hasAHT20 || hasBH1750 || hasOLED);
    }

    if (scl == PIN_PUMP2_IN2) {
      Wire.end();
      pinMode(PIN_PUMP2_IN2, OUTPUT);
      digitalWrite(PIN_PUMP2_IN2, LOW);
    }
  }

  Wire.end();
  pinMode(PIN_PUMP2_IN2, OUTPUT);
  digitalWrite(PIN_PUMP2_IN2, LOW);
  activeSdaPin = -1;
  activeSclPin = -1;
  return false;
}

// ============================================================
// SETUP & LOOP
// ============================================================
void setup() {
  Serial.begin(UART_BAUD);
  Serial.setTimeout(50);
#if defined(ARDUINO_USB_CDC_ON_BOOT) && (ARDUINO_USB_CDC_ON_BOOT == 1)
  Serial0.begin(UART_BAUD);
  Serial0.setTimeout(50);
#endif
  delay(200);

  pinMode(PIN_BTN_BOOT, INPUT_PULLUP);
  analogReadResolution(12);        // ADC 12-bit (0..4095)
  analogSetAttenuation(ADC_11db);  // Do full dai dien ap 0..3.3V cho GPIO18 (MH2) / GPIO7 (MH1)

  setupMotorsPWM();
  allOff();

  // Tu dong do va khoi tao bus I2C (AHT20 0x38, BH1750 0x23, OLED 0x3C)
  initOrRecoverI2C();

  if (hasOLED) {
    display.clearDisplay();
    display.setTextSize(1);
    display.setTextColor(SSD1306_WHITE);
    display.setCursor(0, 20);
    display.println("SmartGarden ESP32-S3");
    display.setCursor(0, 34);
    display.println("Mode: MANUAL + WIFI");
    display.display();
    delay(600);
  }

  // Chay ket noi Wi-Fi & HTTP Online tren Core 0 de Core 1 doc cam bien/UART muot 100%
  xTaskCreatePinnedToCore(wifiHttpTask, "wifiHttpTask", 8192, nullptr, 1, nullptr, 0);

  Serial.println("{\"status\":\"READY\",\"mode\":\"UART\"}");
}

void loop() {
  unsigned long now = millis();

  // 1. Luon kiem tra nut BOOT (GPIO0), lenh USB UART, lenh HTTP Online va nhip Coi
  checkBootButton();
  handleSerialCommand();
  handlePendingHttpCommands();
  updateBuzzerAlarm(now);

  // 2. Doc cam bien & xu ly dieu khien theo chu ky
  if (!i2cPausedForPump2 && !hasAHT20 && !hasBH1750 && (now - lastI2cRetryMs >= 5000)) {
    lastI2cRetryMs = now;
    initOrRecoverI2C();
  }

  if (now - lastSensorMs >= SENSOR_INTERVAL_MS) {
    lastSensorMs = now;
    readAllSensors();

    if (currentMode == MODE_OFFLINE_AUTO) {
      runOfflineAuto();
    } else if (currentMode == MODE_ALL_OFF) {
      allOff();
    }

    sendTelemetryUART();
  }

  // 3. Cap nhat man hinh OLED
  if (now - lastOledMs >= OLED_INTERVAL_MS) {
    lastOledMs = now;
    updateOLED();
  }
}
