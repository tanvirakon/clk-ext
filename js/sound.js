const ALARM_URL = "../assets/idiot.mp3";

let alarm = null;

/** Play the alarm sound. The audio file is only loaded the first time it's needed. */
export function playAlarm() {
  alarm ??= new Audio(ALARM_URL);
  alarm.currentTime = 0;
  alarm.play().catch((error) => {
    console.error("Error playing alarm sound:", error);
  });
}
