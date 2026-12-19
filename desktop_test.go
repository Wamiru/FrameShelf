package main

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestBundledFiles(t *testing.T) {
	for _, path := range []string{"/", "/app.mjs", "/media-store.mjs", "/manifest.webmanifest", "/assets/icon-192.png", "/media/quiet-orbit.mp4"} {
		request := httptest.NewRequest(http.MethodGet, path, nil)
		response := httptest.NewRecorder()
		appHandler().ServeHTTP(response, request)
		if response.Code != http.StatusOK {
			t.Errorf("%s returned %d", path, response.Code)
		}
	}
}

func TestRangeAndPrivateFiles(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/media/quiet-orbit.mp4", nil)
	request.Header.Set("Range", "bytes=0-9")
	response := httptest.NewRecorder()
	appHandler().ServeHTTP(response, request)
	if response.Code != http.StatusPartialContent || response.Body.Len() != 10 {
		t.Fatal("Invalid range response")
	}
	response = httptest.NewRecorder()
	appHandler().ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/go.mod", nil))
	if response.Code != http.StatusNotFound {
		t.Fatal("Private file was exposed")
	}
}
