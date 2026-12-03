using System.Collections;
using System.Collections.Generic;
using UnityEngine;

using System.Threading;

public class commandOnClick : MonoBehaviour {

    ArduinoComm ardComm;

    public int byte1 = 16;
    public int byte2 = 128;
    public int byte3 = 0;
    public int byte4 = 0;

    // Use this for initialization
    void Start () {

        ardComm = this.transform.parent.gameObject.GetComponent<ArduinoComm>();

    }
	
	// Update is called once per frame
	void Update () {
		
	}



    void OnMouseDown()
    {
        //The below setting are for the Hello handshake
        byte[] buffer = { 0, 0, 0, 0 };
        buffer[0] = System.Convert.ToByte(byte1);
        buffer[1] = System.Convert.ToByte(byte2);
        buffer[2] = System.Convert.ToByte(byte3);
        buffer[3] = System.Convert.ToByte(byte4);
        ardComm.GetSP().Write(buffer, 0, 4);
        Debug.Log("Cmd Sent");
        Thread.Sleep(1000);  // let time for the arduino to treat the command before we read the answer

        int intReturnASCII = 0;
        // char charReturnValue = (char)intReturnASCII;
        int count = 8;
        //count = sp.BytesToRead;
        string returnMessage = "";
        while (count > 0)
        {
            intReturnASCII = ardComm.GetSP().ReadByte();
            returnMessage = returnMessage + System.Convert.ToChar(intReturnASCII);
            count--;
        }
        //ComPort.name = returnMessage;
        Debug.Log(returnMessage); 
    }

}
