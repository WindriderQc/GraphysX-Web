using System.Collections;
using System.Collections.Generic;
using UnityEngine;

using System;
using System.IO;
using System.IO.Ports;
using System.Threading;

public class ArduinoComm : MonoBehaviour {


    SerialPort sp;
    public string ComPort = "COM5";
    public string[] ports;// = {""};
    public bool bConnected = false;
    float[] lastLoop = { 0, 0, 0 }; //Last Loop serial comm

    // Use this for initialization
    void Start()
    {
        Debug.Log("Starting process...");
        
        ports = SerialPort.GetPortNames();
        // comboBoxPort.Items.AddRange(ports);

        try
        {
            sp = new SerialPort(ComPort, 9600); // 115200); //, Parity.None, 8, StopBits.One); 
            sp.Open();
            Debug.Log("opened ok");
        }
        catch (Exception e)
        {
          
            Debug.Log("Error opening port " + e.ToString()); // I never see this message
        }

        if (DetectArduino())
            Debug.Log(" Arduino PortFound!");
        else
            Debug.Log(" Arduino Port Not Found...");

        
    }


    // Update is called once per frame
    void Update () {


        string value = sp.ReadLine(); //Read the information
        string[] vec3 = value.Split(','); //My arduino script returns a 3 part value (IE: 12,30,18)
        if (vec3[0] != "" && vec3[1] != "" && vec3[2] != "") //Check if all values are recieved
        {
            Debug.Log(value);
            lastLoop[0] = float.Parse(vec3[0]);  //Set new values to last time values for the next loop
            lastLoop[1] = float.Parse(vec3[1]);
            lastLoop[2] = float.Parse(vec3[2]);
            sp.BaseStream.Flush(); //Clear the serial information so we assure we get new information.
        }



    }

    public SerialPort GetSP()
    {
        return sp;
    }

    private bool DetectArduino()
    {

        //The below setting are for the Hello handshake
        byte[] buffer = { 0, 0, 0, 0 };
        buffer[0] = System.Convert.ToByte(16);
        buffer[1] = System.Convert.ToByte(128);
        buffer[2] = System.Convert.ToByte(0);
        buffer[3] = System.Convert.ToByte(0);
        sp.Write(buffer, 0, 4);
        Thread.Sleep(1000);  // let time for the arduino to treat the command before we read the answer

        int intReturnASCII = 0;
        // char charReturnValue = (char)intReturnASCII;
        int count = 8;
       // count = sp.BytesToRead;
        string returnMessage = "";
        while (count > 0)
        {
            intReturnASCII = sp.ReadByte();
            returnMessage = returnMessage + System.Convert.ToChar(intReturnASCII);
            count--;
        }
        //ComPort.name = returnMessage;

        if (returnMessage.Contains("COMOK"))
        {
            //textBoxSerial.Text = returnMessage;
            bConnected = true;
           
            return true;
        }
        else
        {
            bConnected = false;
            return false;
        }
    }

}
