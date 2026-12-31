// 잡음 지우개 라이브러리(OpenImageDenoise 2)의 필요한 함수만 적은 머리말
#pragma once
#include <cstddef>
extern "C" {
typedef struct OIDNDeviceImpl* OIDNDevice; typedef struct OIDNBufferImpl* OIDNBuffer; typedef struct OIDNFilterImpl* OIDNFilter;
enum { OIDN_DEVICE_TYPE_CPU = 1 }; enum { OIDN_ERROR_NONE = 0 }; enum { OIDN_FORMAT_FLOAT3 = 3 };
OIDNDevice oidnNewDevice(int type); void oidnCommitDevice(OIDNDevice); void oidnReleaseDevice(OIDNDevice); int oidnGetDeviceError(OIDNDevice, const char**);
OIDNBuffer oidnNewBuffer(OIDNDevice, size_t); void oidnReadBuffer(OIDNBuffer, size_t, size_t, void*); void oidnWriteBuffer(OIDNBuffer, size_t, size_t, const void*); void oidnReleaseBuffer(OIDNBuffer);
OIDNFilter oidnNewFilter(OIDNDevice, const char*); void oidnSetFilterImage(OIDNFilter, const char*, OIDNBuffer, int, size_t, size_t, size_t, size_t, size_t); void oidnSetFilterBool(OIDNFilter, const char*, bool); void oidnCommitFilter(OIDNFilter); void oidnExecuteFilter(OIDNFilter); void oidnReleaseFilter(OIDNFilter);
}
