/********************************************************
* Copyright (C) DubCrew :)								*
* File:			TemplateTV3D.cpp						*
* Description:	TrueVision3D Test Template				*
* Written By:	YB										*
********************************************************/

#include "stdafx.h"
#include "stdio.h"
#include <math.h>  // pour les sin, cos,tan, etc...
#include "tv3dcpp.h"
#include "resrc1.h"
#include "Users.h"
#include "Serialwnd.h"
#include "Simulation.h"
#include <commctrl.h>
#include "desktop.h"



#pragma warning(disable: 4244) // conversion from int to float


//int iNbrUsers = 0;

// définition des classe utilisées
// Notre plateforme de simulation
Simulation * Simulateur = 0;

// GLOBAL
CUSERS cUsers;
HWND g_hWndDialog=NULL;
CDesktop g_objDesktop; // Must be GLOBAL, if we use private class member function g_objDesktop.Restore()


UINT uiIDAlarm;
char *ptrcTimeOn;
char *ptrcTimeOff;
UINT uiEtatAlarm;


CSerialWnd cSerialWnd;
// serial comm buffer
char szBuffer[101];


//char CamPos[35]; // pour l'affichage de la pos de la cam dans la status bar


HINSTANCE g_hInst;

HWND WindowHandle;
HWND hStatus;
HWND Window2Handle;

LRESULT CALLBACK WndProc(HWND WindowHandle, UINT msg, WPARAM wParam, LPARAM lParam);
LRESULT CALLBACK WndProc2(HWND Window2Handle, UINT msg, WPARAM wParam, LPARAM lParam);
BOOL CALLBACK AboutDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam);
BOOL CALLBACK SetAlarmsDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam);
BOOL CALLBACK SetTimeDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam);
BOOL CALLBACK SetCOMPortDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam);
BOOL CALLBACK ChangeWallpaperDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam);


int InitApp(HINSTANCE g_hInst);
//void GetCamPosNSpeedFactor4StatusBar(void);
void Unload(void);


//WinMain: The entry point to everything Windows
int APIENTRY WinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, LPSTR lpCmdLine, int nCmdShow)
{	
	g_hInst = hInstance;
	InitApp(g_hInst);
	
	MSG msg;
 	msg.message = WM_NULL;

	
	
	//AppPath is a small Macro function in tv3dcpp lib to return the path
	//of a file you pass to it, in this case we get the application path
	char path[256];
	char srchpath[256];
	HMODULE Module = (HMODULE)hInstance;
	GetModuleFileName(Module,path,255); 
	//Set the search directory of the objects, textures, ...
	AppPath(path,srchpath);	

    // Création de notre simulateur
	Simulateur = new Simulation();
	Simulateur->initialiser(WindowHandle, srchpath);

	if(Simulateur->IsCEGUIActive())
		ShowCursor		(false);
	else
		ShowCursor		(true);
		
	//*** Main loop ***//	
	while( msg.message!=WM_QUIT)
	{
		if(PeekMessage( &msg, NULL, 0U, 0U, PM_REMOVE ) )
		{
			TranslateMessage( &msg );
			DispatchMessage( &msg );
		}
		else
		{		
		Simulateur->animer();
		if(Simulateur->bDEBUGmode)
		  {
		  // GetCamPosNSpeedFactor4StatusBar();
		  // SendMessage(hStatus, SB_SETTEXT, 1, (LPARAM)CamPos);
		  }		
		}
	}		
	// Free everything
	Unload();
	//Exit sucessfully
	return 0;
}


int InitApp(HINSTANCE g_hInst)
{
	InitCommonControls(); 
	HBRUSH g_hbrBackground = CreateSolidBrush(RGB(0, 0, 0));

	WNDCLASSEX wc; 
	wc.cbSize = sizeof(WNDCLASSEX);
	wc.style = CS_CLASSDC;
	wc.lpfnWndProc = WndProc;
	wc.cbClsExtra = 0L;
	wc.cbWndExtra = 0L;
	wc.hInstance = GetModuleHandle(NULL); //  ou =g_hInst;
	wc.hIcon = LoadIcon(GetModuleHandle(NULL), MAKEINTRESOURCE(IDI_MYICON));
	wc.hCursor = NULL;
	wc.hbrBackground = g_hbrBackground; //(HBRUSH) GetStockObject(BLACK_BRUSH); 
	wc.lpszMenuName = MAKEINTRESOURCE(IDR_MYMENU);
	wc.lpszClassName = "TV3D Test Area";
	wc.hIconSm = (HICON)LoadImage(GetModuleHandle(NULL), MAKEINTRESOURCE(IDI_MYICON), IMAGE_ICON, 16, 16, 0);

	RegisterClassEx(&wc);
	

	WNDCLASSEX wc2 = { sizeof(WNDCLASSEX), CS_CLASSDC, WndProc2, 0L, 0L,
                      GetModuleHandle(NULL), NULL, NULL, NULL, NULL,
                      "Window2", NULL };
 	RegisterClassEx(&wc2);

	
//*** Creation de la Window principale ***//	
	WindowHandle = CreateWindow( "TV3D Test Area", "Atmel Card Control Interface with TV3D V0.1a - C++ by YB",
                              WS_OVERLAPPEDWINDOW, 100, 100, 800, 600,
                              GetDesktopWindow(), NULL, wc.hInstance, NULL );

//*** Creation du editbox pour afficher la comm série ***//
/*	eShowSerialCom  = CreateWindow("EDIT",      // predefined class 
                                    NULL,        // no window title 
                                    WS_CHILD | WS_VISIBLE | WS_VSCROLL | 
                                    ES_LEFT | ES_MULTILINE | ES_AUTOVSCROLL, 
                                    1, 35, 110, 100,  // set size in WM_SIZE message 
                                    WindowHandle,        // parent window 
                                    (HMENU) NULL,   // edit control ID 
                                    (HINSTANCE) GetWindowLong(WindowHandle, GWL_HINSTANCE), 
                                    NULL);       // pointer not needed 
 
	*/
			

//*** Creation de la Status Bar dans le bas de la fenetre principale ***//
	hStatus = CreateWindowEx(0, STATUSCLASSNAME, NULL,
        WS_CHILD | WS_VISIBLE | SBARS_SIZEGRIP, 0, 0, 0, 0,
        WindowHandle, (HMENU)IDC_MAIN_STATUS, GetModuleHandle(NULL), NULL);

	int statwidths[] = {100, -1};
    SendMessage(hStatus, SB_SETPARTS, sizeof(statwidths)/sizeof(int), (LPARAM)statwidths);
    SendMessage(hStatus, SB_SETTEXT, 0, (LPARAM)"Hi there :)");
	SendMessage(hStatus, SB_SETTEXT, 1, (LPARAM)" Rendering...");

//*** Creation d'une 2e windows pour fin de test ***//
	Window2Handle = CreateWindow( "Window2", "Second Window",
                              WS_OVERLAPPEDWINDOW, 100, 100, 640, 480,
                              WindowHandle, NULL, wc2.hInstance, NULL );
	



	// there is a problem creating the window
	if (WindowHandle ==  NULL)
	{
		MessageBox(NULL, "Unable to Create a Window", "Error", MB_OK);
		return false;
	}
// there is a problem creating the 2nd window
	if (Window2Handle ==  NULL)
	{
		MessageBox(NULL, "Unable to Create the 2nd Window", "Error", MB_OK);
		return false;
	}






 	ShowWindow		(WindowHandle, SW_SHOW);
 	UpdateWindow	(WindowHandle);
 	SetFocus		(WindowHandle);

	return(true);
}
/*
void GetCamPosNSpeedFactor4StatusBar(void)
{

Simulateur->GetCamPosNSpeedFactor();
float SFactor = Simulateur->SpeedFactor / 1000;
int cx = Simulateur->D3DCamPos.x;
int cy = Simulateur->D3DCamPos.y;
int cz = Simulateur->D3DCamPos.z;
char xMil,xCen,xDiz,xUni;
char yMil,yCen,yDiz,yUni;
char zMil,zCen,zDiz,zUni;
char FacMil,FacCen,FacDiz,FacUni;

xMil = (cx/1000); 
xCen = ((cx-(xMil*1000)) /100);
xDiz = ((cx-((xMil*1000)+(xCen*100))) /10);
xUni = (cx-((xMil*1000)+(xCen*100)+(xDiz*10)));

yMil = (cy/1000); 
yCen = ((cy-(yMil*1000)) /100);
yDiz = ((cy-((yMil*1000)+(yCen*100))) /10);
yUni = (cy-((yMil*1000)+(yCen*100)+(yDiz*10)));

zMil = (cz/1000); 
zCen = ((cz-(zMil*1000)) /100);
zDiz = ((cz-((zMil*1000)+(zCen*100))) /10);
zUni = (cz-((zMil*1000)+(zCen*100)+(zDiz*10)));

FacMil = (SFactor/1000);
FacCen = ((SFactor-(FacMil*1000)) /100);
FacDiz = ((SFactor-((FacMil*1000)+(FacCen*100))) /10);
FacUni = (SFactor-((FacMil*1000)+(FacCen*100)+(FacDiz*10)));

CamPos[0]='P';
CamPos[1]='o';
CamPos[2]='s';
CamPos[3]=':';				
CamPos[4]='x';
if(cx < 0)
{
 CamPos[5] = '-';
 CamPos[6] = -xMil+ 0x30;   // + 0x30 pour convertir le chiffre en caractere ASCII
 CamPos[7] = -xCen+ 0x30;
 CamPos[8] = -xDiz+ 0x30;
 CamPos[9] = -xUni+ 0x30;
}else{
	CamPos[5] = ' ';
	CamPos[6] = xMil+ 0x30;   // + 0x30 pour convertir le chiffre en caractere ASCII
	CamPos[7] = xCen+ 0x30;
	CamPos[8] = xDiz+ 0x30;
	CamPos[9] = xUni+ 0x30;
	}
CamPos[10] = ' ';
CamPos[11] = 'y';
if(cy < 0)
{
 CamPos[12] = '-';
 CamPos[13] = -yMil+ 0x30;
 CamPos[14] = -yCen+ 0x30;
 CamPos[15] = -yDiz+ 0x30;
 CamPos[16] = -yUni+ 0x30;
}else{
	CamPos[12] = ' ';
	CamPos[13] = yMil+ 0x30;
	CamPos[14] = yCen+ 0x30;
	CamPos[15] = yDiz+ 0x30;
	CamPos[16] = yUni+ 0x30;
	}
CamPos[17] = ' ';
CamPos[18] = 'z';
if(cz < 0)
{
 CamPos[19] = '-';
 CamPos[20] = -zMil+ 0x30;
 CamPos[21] = -zCen+ 0x30;
 CamPos[22] = -zDiz+ 0x30;
 CamPos[23] = -zUni+ 0x30;
}else{
	CamPos[19] = ' ';
	CamPos[20] = zMil+ 0x30;
	CamPos[21] = zCen+ 0x30;
	CamPos[22] = zDiz+ 0x30;
	CamPos[23] = zUni+ 0x30;
	}

CamPos[24] = ' ';
CamPos[25] = 'S';
CamPos[26] = 'F';
CamPos[27] = FacMil+ 0x30; 
CamPos[28] = FacCen+ 0x30;
CamPos[29] = FacDiz+ 0x30;
CamPos[30] = FacUni+ 0x30;
}*/
void Unload(void)
{
if(cSerialWnd.IsOpen())
	{
	cSerialWnd.Close();  // Close the serial port
	}
	
delete Simulateur;


}
LRESULT CALLBACK WndProc(HWND WindowHandle, UINT msg, WPARAM wParam, LPARAM lParam)
{
char cTmpCar, cIO;

if (msg == CSerialWnd::mg_nDefaultComMsg)
   {
       // A serial message occurred
       const CSerialWnd::EEvent eEvent = CSerialWnd::EEvent(LOWORD(wParam));
       const CSerialWnd::EError eError = CSerialWnd::EError(HIWORD(wParam));

       switch (eEvent)
       {
       case CSerialWnd::EEventRecv:
           // TODO: Read data from the port   
		   // Read data, until there is nothing left
			DWORD dwBytesRead = 0;
			do
			{
				// Read data from the COM-port
				long lLastError = cSerialWnd.Read(szBuffer,sizeof(szBuffer)-1,&dwBytesRead);
				if (lLastError != ERROR_SUCCESS)
				{
					MessageBox(NULL, "Error Reading Serial Comm!", "Comm Bad", MB_OK);
					return 0;
				}
				if (dwBytesRead > 0)
				{
					// Finalize the data, so it is a valid string
					szBuffer[dwBytesRead] = '\0';			
				}
			}
		    while (dwBytesRead == sizeof(szBuffer)-1);

           break;
          }
         
       // Return successful
       return 0;
   }  // fin du message serialcomm





	switch(msg)
	{	
	case WM_COMMAND:
		{
		switch(LOWORD(wParam))
            {
				case ID_FILE_EXIT:{
					 PostMessage(WindowHandle, WM_CLOSE, 0, 0);
								  }break;

				case ID_HELP_ABOUT:{
					  int ret = DialogBox(GetModuleHandle(NULL), MAKEINTRESOURCE(IDD_ABOUT), WindowHandle, AboutDlgProc);
					  if(ret == -1)
					     {
						  MessageBox(WindowHandle, "Dialog failed!", "Error",
						  MB_OK | MB_ICONINFORMATION);
						 }
								   }break; 

				case ID_STUFF_SETALARMS:{
					 int ret = DialogBox(GetModuleHandle(NULL), MAKEINTRESOURCE(IDD_DIALOG_SETALARMS), WindowHandle, SetAlarmsDlgProc);
					 if(ret == -1)
					    {
						  MessageBox(WindowHandle, "Dialog failed!", "Error", MB_OK | MB_ICONINFORMATION);
						 }				
										}break;
				
				case ID_STUFF_SETATMELTIME:{
					 int ret = DialogBox(GetModuleHandle(NULL), MAKEINTRESOURCE(IDD_DIALOG_SETTIME), WindowHandle, SetTimeDlgProc);
					 if(ret == -1)
					     {
						  MessageBox(WindowHandle, "Dialog failed!", "Error", MB_OK | MB_ICONINFORMATION);
						 }				
										   }break;	
				
				case ID_STUFF_SELECTCOMPORT:{
					 int ret = DialogBox(GetModuleHandle(NULL), MAKEINTRESOURCE(IDD_DIALOG_COMPORT), WindowHandle, SetCOMPortDlgProc);
					  if(ret == -1)
					    {
						  MessageBox(WindowHandle, "Dialog failed!", "Error",MB_OK | MB_ICONINFORMATION);
					    }				
											}break;

				case ID_STUFF_CHANGEWALLPAPER:{
					  int ret = DialogBox(GetModuleHandle(NULL), MAKEINTRESOURCE(IDD_DIALOG1), WindowHandle, ChangeWallpaperDlgProc);
						if(ret == -1)
						  {
						    MessageBox(WindowHandle, "Dialog failed!", "Error",MB_OK | MB_ICONINFORMATION);
						  }
											}break;
				case ID_IO_ON:{
							cIO = Simulateur->GetIO();
							cTmpCar = 'D';
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							cTmpCar = cIO;
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							}break;

				case ID_IO_OFF:{
							cIO = Simulateur->GetIO();
							cTmpCar = 'E';
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							cTmpCar = cIO;
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							}break;

				 default:break;
			} // fin du switch LOWORD
		break;
		} // fin du case WM_COMMAND
	case WM_CLOSE:{
            DestroyWindow(WindowHandle);
				  break;
				  }
	
	case WM_DESTROY:{ 
			PostQuitMessage(0);
			return 0;
					break;
					}


	default:break; 
	} // fin du switch msg


	return DefWindowProc(WindowHandle, msg, wParam, lParam);

} 

LRESULT CALLBACK WndProc2(HWND Window2Handle, UINT msg, WPARAM wParam, LPARAM lParam)
{

	switch(msg)
	{	
		case WM_DESTROY: 
		{ 
			ShowWindow(WindowHandle,SW_MAXIMIZE);
			SetFocus(WindowHandle);
		} break;


		default:break; 
	} 


	return DefWindowProc(Window2Handle, msg, wParam, lParam);

} 

BOOL CALLBACK AboutDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam)
{
    switch(msg)
    {
        case WM_INITDIALOG:
				return TRUE;
        case WM_COMMAND:
            switch(LOWORD(wParam))
            {
                case IDOK:
                    EndDialog(wpHWnd, IDOK);
                break;
                case IDCANCEL:
                    EndDialog(wpHWnd, IDCANCEL);
                break;
            }
        break;
        default:
            return FALSE;
    }
    return TRUE;
}

BOOL CALLBACK SetTimeDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam)
{
   char *ptrcTime;
//   char cTime[4];
   char cTmpCar;
	
	switch(msg)
    {
        case WM_INITDIALOG:
			{
				//SetFormat("HHmmss") ; 
			}
        return TRUE;
        case WM_COMMAND:
            switch(LOWORD(wParam))
            {
                case IDOK:
						// We get the string they entered
						// First we need to find out how long it is so that we can
						// allocate some memory
						int len1;
						char* buf1;						
						len1 = GetWindowTextLength(GetDlgItem(wpHWnd, IDC_DATETIMEPICKER1));
						if(len1 > 0)
						{
							// Now we allocate, and get the string into our buffer					
							buf1 = (char*)GlobalAlloc(GPTR, len1 + 1);
							GetDlgItemText(wpHWnd, IDC_DATETIMEPICKER1, buf1, len1 + 1);
						    ptrcTime = buf1;
							
							cTmpCar = 'S';
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							cTmpCar = ptrcTime[0];
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							cTmpCar = ptrcTime[1];
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							cTmpCar = ptrcTime[3];
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
							cTmpCar = ptrcTime[4];
							cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
						}
						

                    EndDialog(wpHWnd, IDOK);
                break;
                case IDCANCEL:
                    EndDialog(wpHWnd, IDCANCEL);
                break;
            }
        break;
        default:
            return FALSE;
    }
    return TRUE;
}
BOOL CALLBACK SetAlarmsDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam)
{
	int ite;
	char cSendString[12]; 
	char cTmpCar;
	char *Car2Send = "";

    switch(msg)
    {
        case WM_INITDIALOG:
		  SendDlgItemMessage(wpHWnd, IDC_COMBO_ETATALARM, CB_ADDSTRING, 0, (LPARAM)"OFF");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_ETATALARM, CB_ADDSTRING, 0, (LPARAM)"ON");	  
		  SendDlgItemMessage(wpHWnd, IDC_COMBO_ETATALARM, CB_SETCURSEL, uiEtatAlarm, 0);


		  SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"0");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"1");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"2");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"3");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"4");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"5");
		  SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"6");
          SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_ADDSTRING, 0, (LPARAM)"7");	  
		  SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_SETCURSEL, uiIDAlarm, 0);
         
		
		
		  return TRUE;
        case WM_COMMAND:
            switch(LOWORD(wParam))
            {
                case IDOK:
                  
					    uiIDAlarm = SendDlgItemMessage(wpHWnd, IDC_COMBO_IDALARM, CB_GETCURSEL, 0, 0);
					    if(IsDlgButtonChecked(wpHWnd, IDC_RADIO_ETATALARM) == BST_CHECKED)
                             uiEtatAlarm = 1;
						else
							uiEtatAlarm = 0;

						// We get the string they entered
						// First we need to find out how long it is so that we can
						// allocate some memory
						int len;
						char* buf;
						
						len = GetWindowTextLength(GetDlgItem(wpHWnd, IDC_EDIT_TIMEON));
						if(len > 0)
						{
							// Now we allocate, and get the string into our buffer					
							buf = (char*)GlobalAlloc(GPTR, len + 1);
							GetDlgItemText(wpHWnd, IDC_EDIT_TIMEON, buf, len + 1);
						    ptrcTimeOn = buf;
						}
						len = GetWindowTextLength(GetDlgItem(wpHWnd, IDC_EDIT_TIMEOFF));
						if(len > 0)
						{
							// Now we allocate, and get the string into our buffer				
							buf = (char*)GlobalAlloc(GPTR, len + 1);
							GetDlgItemText(wpHWnd, IDC_EDIT_TIMEOFF, buf, len + 1);
						    ptrcTimeOff = buf;
						}

					
					cSendString[0] = 'C';
					cSendString[1] =	(uiIDAlarm + 0x30);
					cSendString[2] =	ptrcTimeOn[0];
					cSendString[3] =	ptrcTimeOn[1];
					cSendString[4] =	ptrcTimeOn[2];
					cSendString[5] =	ptrcTimeOn[3];
					cSendString[6] =	ptrcTimeOff[0];
					cSendString[7] =	ptrcTimeOff[1];
					cSendString[8] =	ptrcTimeOff[2];
					cSendString[9] =	ptrcTimeOff[3];
					cSendString[10] =	(uiEtatAlarm + 0x30);
					cSendString[11] = '\0';
					for(ite=0;ite<11;ite++)
					{
					cTmpCar = cSendString[ite];
					
					cSerialWnd.Write(&cTmpCar,sizeof(cTmpCar));
					}
					
					EndDialog(wpHWnd, IDOK);
                break;
                case IDCANCEL:
                    EndDialog(wpHWnd, IDCANCEL);
                break;
            }
        break;
        default:
            return FALSE;
    }
    return TRUE;
}


BOOL CALLBACK SetCOMPortDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam)
{
int iCOM;
long lResult;
	switch(msg)
    {
        case WM_INITDIALOG:
			{
				//SetFormat("HHmmss") ; 
			}
        return TRUE;
        case WM_COMMAND:
            switch(LOWORD(wParam))
            {
                case IDOK:
					if(IsDlgButtonChecked(wpHWnd, IDC_RADIO1) == BST_CHECKED)
                             iCOM = 1;
					if(IsDlgButtonChecked(wpHWnd, IDC_RADIO2) == BST_CHECKED)
                             iCOM = 2;
					if(IsDlgButtonChecked(wpHWnd, IDC_RADIO3) == BST_CHECKED)
                             iCOM = 3;
					if(IsDlgButtonChecked(wpHWnd, IDC_RADIO4) == BST_CHECKED)
                             iCOM = 4;

					switch(iCOM)
					     {
						case 1:
							 lResult = cSerialWnd.Open((LPCTSTR)"COM1",WindowHandle,WM_NULL,0,0,0 );   // Ouverture du COM1
								if (lResult !=  ERROR_SUCCESS)
									{
									MessageBox(NULL, "Unable to Open Com Port", "Error", MB_OK);
									return false;
									}
								cSerialWnd.Setup(
							     CSerial::EBaudrate(9600),
								 CSerial::EDataBits(8),
								 CSerial::EParity(NOPARITY),
								 CSerial::EStopBits(ONESTOPBIT));
								cSerialWnd.SetupHandshaking(CSerial::EHandshakeOff);
							break;
						case 2:
							 lResult = cSerialWnd.Open((LPCTSTR)"COM2",WindowHandle,WM_NULL,0,0,0 );   // Ouverture du COM2
								if (lResult !=  ERROR_SUCCESS)
									{
									MessageBox(NULL, "Unable to Open Com Port", "Error", MB_OK);
									return false;
									}
								cSerialWnd.Setup(
							     CSerial::EBaudrate(9600),
								 CSerial::EDataBits(8),
								 CSerial::EParity(NOPARITY),
								 CSerial::EStopBits(ONESTOPBIT));
								cSerialWnd.SetupHandshaking(CSerial::EHandshakeOff);
							break;
						case 3:
							 lResult = cSerialWnd.Open((LPCTSTR)"COM3",WindowHandle,WM_NULL,0,0,0 );   // Ouverture du COM3
								if (lResult !=  ERROR_SUCCESS)
									{
									MessageBox(NULL, "Unable to Open Com Port", "Error", MB_OK);
									return false;
									}
								cSerialWnd.Setup(
							     CSerial::EBaudrate(9600),
								 CSerial::EDataBits(8),
								 CSerial::EParity(NOPARITY),
								 CSerial::EStopBits(ONESTOPBIT));
								cSerialWnd.SetupHandshaking(CSerial::EHandshakeOff);
							break;
						case 4:
							 lResult = cSerialWnd.Open((LPCTSTR)"COM4",WindowHandle,WM_NULL,0,0,0 );   // Ouverture du COM4
								if (lResult !=  ERROR_SUCCESS)
									{
									MessageBox(NULL, "Unable to Open Com Port", "Error", MB_OK);
									return false;
									}
								cSerialWnd.Setup(
							     CSerial::EBaudrate(9600),
								 CSerial::EDataBits(8),
								 CSerial::EParity(NOPARITY),
								 CSerial::EStopBits(ONESTOPBIT));
								cSerialWnd.SetupHandshaking(CSerial::EHandshakeOff);
							break;

					     }


                    EndDialog(wpHWnd, IDOK);
                break;
                case IDCANCEL:
                    EndDialog(wpHWnd, IDCANCEL);
                break;
            }
        break;
        default:
            return FALSE;
    }
    return TRUE;

}

BOOL CALLBACK ChangeWallpaperDlgProc(HWND wpHWnd, UINT msg, WPARAM wParam, LPARAM lParam)
{
// CODE A VERIFIER CAR COPIER COLLER

	const int MAX = 100;
	char text[MAX] = {0};
	HWND hwndTextBox = NULL;
	BOOL bSuccess=FALSE;
	
	switch(msg)
	{
		case WM_INITDIALOG:
		{
			::g_hWndDialog = wpHWnd;
			break;
		} // case WM_INITDIALOG:
		
		case WM_DESTROY: 
		{
			PostQuitMessage(0);   
			break;				
		} // case WM_DESTROY: 

		case WM_CLOSE: 
		{
			::DestroyWindow(g_hWndDialog);   
			break;				
		} // 	case WM_CLOSE: 


		case WM_COMMAND:
		{
			switch( wParam ) 
			{

				case IDCANCEL1:
				{
						EndDialog(wpHWnd, TRUE );
						return TRUE;
				} // 	case IDCANCEL1:


				case IDC_SET:
				{
					BOOL bIsChecked = FALSE;
					UINT iIndex=0;
				
					const UINT uCtrlIDs[1][5] = {{IDC_CENTERED,IDC_TILED,IDC_STRETCHED,IDC_NONE,IDC_RESTORE}};
				
				
					for(iIndex = CDesktop::Centered; iIndex <= CDesktop::Restored; iIndex++)
					{
						bIsChecked = ::IsDlgButtonChecked(::g_hWndDialog,uCtrlIDs[0][iIndex]);
						if(bIsChecked)break;
					}

					::LockWindowUpdate(::g_hWndDialog);// Stop flicker

					hwndTextBox = GetDlgItem(wpHWnd,IDC_EDIT1);
				
					if(CDesktop::None != (CDesktop::ShowStatus)iIndex)
					{
						if(GetWindowText(hwndTextBox,text,MAX))
							bSuccess=g_objDesktop.SetDesktopWallpaper(text,(CDesktop::ShowStatus)iIndex);
					}
					else
						bSuccess=g_objDesktop.SetDesktopWallpaper(TEXT(""),(CDesktop::ShowStatus)iIndex);


			
					if(bSuccess)
						MessageBox(0,TEXT("Wallpaper has been changed"),TEXT("Message: SUCCESS"),MB_OK);
					else
						MessageBox(0,TEXT("Error"),TEXT("Message: ERROR"),MB_ICONEXCLAMATION);

					::LockWindowUpdate(0);

					break;
				}// case IDC_SET:

			} // switch( wParam ) 

     break;
      
		} // case WM_COMMAND: 

		default: 
		{
			break;
		}
	}								


		return FALSE;

}
		
		