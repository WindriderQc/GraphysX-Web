//  MeArm controlled by Unity
#include <TFT_LCD_SPFD5408.h>
#include <TimeAlarms.h>
#include "SerialComm.h" //* This uses a 4 byte message 
#include <Servo.h> 

//#define RANDOM_ANALOG_PIN 5             /**< unused analog pin to use as random seed */
// 0 a 1  Rx Tx
#define TEST_OUT 52
#define TEST_IN  53
#define TEST_POT  A8

int potVal;

SerialComm serialComm;
uint8_t LCD_rotation=1;
int data;
char myCol[20];

Servo middle, left, right, claw ;  // creates 4 "servo objects"
int middleV, leftV, rightV, clawV;  


void setup()
{
    // initialize digital pin LED_BUILTIN as an output.
  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, HIGH);   // turn the LED on (HIGH is the voltage level)
  delay(500);                       // wait for a second
  digitalWrite(LED_BUILTIN, LOW);    // turn the LED off by making the voltage LOW
  delay(500);                       // wait for a second
  digitalWrite(LED_BUILTIN, HIGH);   // turn the LED on (HIGH is the voltage level)
  delay(500);                       // wait for a second
  digitalWrite(LED_BUILTIN, LOW);    // turn the LED off by making the voltage LOW
  delay(500); 

  pinMode(TEST_IN, INPUT);
  pinMode(TEST_OUT, OUTPUT);
  serialComm.init(9600);

    // Setting the LCD 
  tft.reset();
  tft.begin(0x9341); // SDFP5408
  tft.setRotation(LCD_rotation); // Need for the Mega, please changed for your choice or rotation initial

   setTime(9, 0, 0, 1, 3, 2017);  //  Should come from USB or Network source  // semble que ca doit etre caller pour que les alarm marche ....  weird


  middle.attach(24);  // attaches the servo on pin 11 to the middle object
  left.attach(26);  // attaches the servo on pin 10 to the left object
  right.attach(28);  // attaches the servo on pin 9 to the right object
  claw.attach(48);  // attaches the servo on pin 6 to the claw object
  middle.write(90);  // attaches the servo on pin 11 to the middle object
  left.write(90);  // attaches the servo on pin 10 to the left object
  right.write(90);  // attaches the servo on pin 9 to the right object
  claw.write(25);
}

void loop()
{    
  tft.fillScreen(BLACK);
  tft.setTextColor(WHITE);  tft.setTextSize(2);
    
  if(digitalRead(TEST_IN))
  {
     tft.setCursor(250, 0);
     tft.print("1-"); 
     digitalWrite(TEST_OUT, HIGH); 
     
  }else{
     tft.setCursor(250, 0);
     tft.print("0-"); 
     digitalWrite(TEST_OUT, LOW); 
  }

  potVal = analogRead(TEST_POT);     
  potVal = map(potVal, 0, 1023, 0, 179); 
  tft.println(potVal);
  claw.write(potVal); // sets the servo position according to the value(degrees)
 
  tft.setCursor(0, 0);
  tft.setTextColor(WHITE);  tft.setTextSize(4);
  tft.println("MeArm v0.1");  
  tft.println();
  tft.setTextColor(GREEN); tft.setTextSize(3);  
  TFTClock();

    
  int lf = 10;  //  character that ends the search = linefeed
  Serial.readBytesUntil(lf, myCol, 4);
  String inString = "";
  inString += myCol[1];
  inString += myCol[2];
  inString += myCol[3];    
  if(strcmp(myCol, "H") == 0)
  {
    Serial.println("Hello");
    Serial.flush();
  }
  else if(strcmp(myCol, "A") == 0)
  {
    digitalWrite(LED_BUILTIN, HIGH);
    Serial.println("LED high");
    Serial.flush();
  }
  else if(strcmp(myCol, "a") == 0)
  {
    digitalWrite(LED_BUILTIN, LOW);
    Serial.println("LED low");
    Serial.flush();
  }
  else if(myCol[0] == 'z') 
  {
    middleV = inString.toInt();
    middle.write(middleV); // sets the servo position according to the value(degrees)
    Serial.println(middleV);
    Serial.flush();
  }
    else if(myCol[0] == 'x')
  {
    left.write(leftV); // sets the servo position according to the value(degrees)
    Serial.println(leftV);
    Serial.flush();
  }
    else if(myCol[0] == 'c')
  {
    right.write(rightV); // sets the servo position according to the value(degrees)
    Serial.println(rightV);
    Serial.flush();
  }
    else if(myCol[0] == 'v')
  {
    claw.write(clawV); // sets the servo position according to the value(degrees)
    Serial.println(clawV);
    Serial.flush();
  }
  else {
    Serial.println("Nano loop");
    Serial.flush();
  }

    tft.setTextColor(WHITE);  tft.setTextSize(4);
    tft.print("Servo z: "); 
    tft.println(middleV); 
    tft.print("Servo x: "); 
    tft.println(leftV); 
    tft.print("Servo c: "); 
    tft.println(rightV); 
    tft.print("Servo v: "); 
    tft.println(clawV); 
    delay(200); // doesn't constantly update the servos which can fry them
  /*
  if(Serial.available())
  {
      data = Serial.read();  
      
      if(data == 'H')
      {
         Serial.println("Hello");
      }else if(data == 'A')
      {
        digitalWrite(LED_BUILTIN, HIGH);
        Serial.println("LED high");
      }else{
        digitalWrite(LED_BUILTIN, LOW);
         Serial.println("LED low");
      }
  }*/
  /*
  if(serialComm.readBuf())
  {
    if(serialComm.inputByte[0] == 16) //Check for start of Message 
    {     
       switch (serialComm.inputByte[1]) //Detect Command type
       {
        case 127:  //Set PIN and value
            switch (serialComm.inputByte[2])
            {
                case 11:
                  //robot.sonicSensor.servo1.write(serialComm.inputByte[3]);
                  break;
                case TEST_PIN:
                  if(serialComm.inputByte[3] == 255) {
                    digitalWrite(TEST_PIN, HIGH); 
                    Serial.print("TEST pin Set High");
                    }
                    else {
                      digitalWrite(TEST_PIN, LOW); 
                      Serial.print("TEST pin Set Low");
                    }
                  break;
            } 
            break;
        case 128:  // Welcome Message
            Serial.print("HELLO FROM ARDUINO");   
            break;		
        case 255:
            Serial.print("SHUTDOWN");
            break;
        case 2:  // Robot Stop 
        case 4:  // Robot TurnL   // TODO : improve... car tourne juste d'un cot� pr�sentement.
        case 6:  // Robot TurnR 
        case 8:  // Robot Move   // TODO : improve... va juste vers l'avant pr�sentement.
           // robot.iAction = serialComm.inputByte[1];
            break; 
        } 
        serialComm.clearBuf();
        Serial.print("-Ok");  //Let the PC know we are ready for more data   //  TODO :  a remplacer par un buffer circulaire
    } 
  } */
}


void TFTprintDigits(int digits){
  // utility function for digital clock display: prints preceding colon and leading 0
  tft.print(":");
  if(digits < 10)
    tft.print('0');
  tft.print(digits);
}
void TFTClock()
{
  tft.print(hour());
  TFTprintDigits(minute());
  TFTprintDigits(second());
  tft.print(" ");
  tft.print(day());
  tft.print(" ");
  tft.print(month());
  tft.print(" ");
  tft.print(year()); 
  tft.println();
}
void TFTTime(int h, int m, int s)
{
  tft.print(h);
  TFTprintDigits(m);
  TFTprintDigits(s);
  tft.println();
}

