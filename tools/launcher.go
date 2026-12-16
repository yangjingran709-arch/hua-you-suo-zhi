// 画有所指：免安装离线启动服务器。网站源码和素材保持原样。
package main

import (
 "flag"
 "fmt"
 "log"
 "mime"
 "net"
 "net/http"
 "os"
 "os/exec"
 "os/signal"
 "path/filepath"
 "runtime"
 "strings"
 "time"
)

func main() {
 rootFlag := flag.String("root", "", "网站目录；默认从可执行程序所在目录向上查找 index.html")
 noOpen := flag.Bool("no-open", false, "测试用：不自动打开浏览器")
 port := flag.Int("port", 0, "本地端口，0 表示自动选择空闲端口")
 flag.Parse()
 root := *rootFlag
 if root == "" {
  exe, err := os.Executable(); if err != nil { log.Fatal(err) }
  root = filepath.Dir(exe)
  for { if info, err := os.Stat(filepath.Join(root, "index.html")); err == nil && !info.IsDir() { break }; parent := filepath.Dir(root); if parent == root { log.Fatal("未找到 index.html，请完整解压作品后再启动。") }; root = parent }
 }
 var err error
 root, err = filepath.Abs(root); if err != nil { log.Fatal(err) }
 if _, err = os.Stat(filepath.Join(root, "index.html")); err != nil { log.Fatal("未找到首页：", err) }
 mime.AddExtensionType(".wasm", "application/wasm")
 mime.AddExtensionType(".mjs", "text/javascript; charset=utf-8")
 mime.AddExtensionType(".js", "text/javascript; charset=utf-8")
 mime.AddExtensionType(".woff2", "font/woff2")
 mime.AddExtensionType(".woff", "font/woff")
 mime.AddExtensionType(".webp", "image/webp")
 mime.AddExtensionType(".mp4", "video/mp4")
 listener, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", *port)); if err != nil { log.Fatal("启动失败：", err) }
 address := listener.Addr().String()
 fileServer := http.FileServer(http.Dir(root))
 handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
  if r.Host != address && r.Host != "localhost:"+strings.Split(address, ":")[1] { http.Error(w, "Local access only", http.StatusForbidden); return }
  w.Header().Set("X-Content-Type-Options", "nosniff")
  w.Header().Set("Cache-Control", "no-cache")
  fileServer.ServeHTTP(w, r)
 })
 server := &http.Server{Handler:handler, ReadHeaderTimeout:10*time.Second}
 url := "http://"+address+"/"
 fmt.Println("画有所指 · 离线作品")
 fmt.Println("网站目录：", root)
 fmt.Println("打开地址：", url)
 fmt.Println("无需联网。请允许浏览器使用摄像头。")
 fmt.Println("体验期间请保持此窗口开启；结束后按 Ctrl+C 或关闭本窗口。")
 if !*noOpen { go func() {
  var cmd *exec.Cmd
  switch runtime.GOOS { case "windows":cmd=exec.Command("rundll32.exe","url.dll,FileProtocolHandler",url); case "darwin":cmd=exec.Command("/usr/bin/open",url); default:cmd=exec.Command("xdg-open",url) }
  if err:=cmd.Run();err!=nil { fmt.Println("未能自动打开浏览器，请在浏览器打开上面的本地地址。") }
 }() }
 stop := make(chan os.Signal,1); signal.Notify(stop,os.Interrupt)
 go func(){ <-stop; server.Close() }()
 if err:=server.Serve(listener);err!=nil && err!=http.ErrServerClosed { log.Fatal(err) }
}
