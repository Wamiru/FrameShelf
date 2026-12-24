using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Microsoft.Win32;

namespace FrameShelf.Native
{
    public class Source { public string url { get; set; } public string label { get; set; } public int quality { get; set; } }
    public class Episode { public string id { get; set; } public string title { get; set; } public List<Source> sources { get; set; } }
    public class Progress { public double time { get; set; } public double duration { get; set; } }
    public class Title
    {
        public string id { get; set; } public string title { get; set; } public string type { get; set; }
        public string year { get; set; } public string description { get; set; } public bool saved { get; set; }
        public bool demo { get; set; } public List<Source> sources { get; set; }
        public List<Episode> episodes { get; set; } public Dictionary<string, Progress> progress { get; set; }
        public Title() { sources = new List<Source>(); episodes = new List<Episode>(); progress = new Dictionary<string, Progress>(); }
    }
    public class Shelf
    {
        public int version { get; set; } public List<Title> items { get; set; } public List<string> providers { get; set; }
        public Shelf() { version = 1; items = new List<Title>(); providers = new List<string>(); }
    }
    public class Catalog { public int version { get; set; } public string name { get; set; } public List<Title> items { get; set; } }

    static class Data
    {
        public static readonly string Root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "FrameShelf", "Native");
        public static readonly string FilePath = Path.Combine(Root, "library.json");
        public static readonly string[] Media = { "quiet-orbit.mp4", "tidal-light.mp4", "paper-mountains.mp4" };
        public static JavaScriptSerializer Json() { return new JavaScriptSerializer { MaxJsonLength = 8000000, RecursionLimit = 40 }; }
        public static bool Https(string value)
        {
            Uri uri;
            return Uri.TryCreate(value, UriKind.Absolute, out uri) && uri.Scheme == "https" && String.IsNullOrEmpty(uri.UserInfo);
        }
        public static bool SourceValid(string value, bool allowFiles)
        {
            if (Https(value)) return true;
            if (value == null) return false;
            if (value.StartsWith("bundle:")) return Media.Contains(value.Substring(7));
            return allowFiles && Path.IsPathRooted(value) && File.Exists(value);
        }
        public static bool Valid(Title item, bool allowFiles)
        {
            if (item == null || String.IsNullOrWhiteSpace(item.id) || String.IsNullOrWhiteSpace(item.title) ||
                (item.type != "movie" && item.type != "series") || item.sources == null || item.episodes == null) return false;
            if (item.progress == null) item.progress = new Dictionary<string, Progress>();
            Func<List<Source>, bool> sources = s => s != null && s.Count > 0 && s.Count <= 10 && s.All(x => x != null && SourceValid(x.url, allowFiles));
            return item.type == "movie" ? sources(item.sources) : item.episodes.Count > 0 && item.episodes.Count <= 200 &&
                item.episodes.All(e => e != null && !String.IsNullOrWhiteSpace(e.id) && !String.IsNullOrWhiteSpace(e.title) && sources(e.sources));
        }
        public static List<Title> Originals()
        {
            string[] ids = { "quiet-orbit", "tidal-light", "paper-mountains" };
            string[] titles = { "The Quiet Orbit", "Tidal Light", "Paper Mountains" };
            string[] descriptions = { "A planet drifts through a distant field of stars.", "Sunlight moves across a quiet sea.", "Layered mountains unfold at dusk." };
            var result = new List<Title>();
            for (int i = 0; i < ids.Length; i++)
                result.Add(new Title { id = ids[i], title = titles[i], type = "movie", year = "2026", description = descriptions[i],
                    demo = true, sources = new List<Source> { new Source { url = "bundle:" + Media[i], label = "Original short", quality = 540 } } });
            result.Add(new Title { id = "blender-sintel-trailer", title = "Sintel — Official Trailer", type = "movie", year = "2010",
                description = "Official trailer for Sintel. © Blender Foundation | durian.blender.org. Creative Commons Attribution 3.0.",
                sources = new List<Source> { new Source { url = "https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4", label = "Official trailer", quality = 480 } } });
            return result;
        }
        public static string MediaPath(string value)
        {
            if (!value.StartsWith("bundle:")) return value;
            string name = value.Substring(7);
            if (!Media.Contains(name)) throw new InvalidDataException("Unknown bundled video.");
            string folder = Path.Combine(Root, "Media");
            Directory.CreateDirectory(folder);
            string path = Path.Combine(folder, name);
            if (!File.Exists(path))
            {
                using (Stream input = typeof(Data).Assembly.GetManifestResourceStream("FrameShelf.Media." + name))
                {
                    if (input == null) throw new InvalidDataException("Bundled video is missing.");
                    using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write)) input.CopyTo(output);
                }
            }
            return path;
        }
        public static string ProviderId(string url, string id)
        {
            using (var hash = SHA256.Create())
                return "provider-" + BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(url + "\n" + id))).Replace("-", "").ToLowerInvariant();
        }
        public static Shelf Read()
        {
            if (!File.Exists(FilePath)) return new Shelf();
            var shelf = Json().Deserialize<Shelf>(File.ReadAllText(FilePath));
            if (shelf == null || shelf.version != 1 || shelf.items == null) throw new InvalidDataException("Invalid library.");
            if (shelf.providers == null) shelf.providers = new List<string>();
            return shelf;
        }
        public static void Save(Shelf shelf)
        {
            Directory.CreateDirectory(Root);
            string temp = FilePath + ".tmp";
            File.WriteAllText(temp, Json().Serialize(shelf), Encoding.UTF8);
            if (File.Exists(FilePath)) File.Replace(temp, FilePath, FilePath + ".bak");
            else File.Move(temp, FilePath);
        }
    }

    static class Theme
    {
        public static Brush Brush(string hex) { return (Brush)new BrushConverter().ConvertFromString(hex); }
        public static readonly Brush Bg = Brush("#10141C"), Panel = Brush("#181E29"), Side = Brush("#131923"),
            Text = Brush("#EDF2F7"), Muted = Brush("#9AA8B9"), Accent = Brush("#9CF3D0"), Line = Brush("#354052");
        public static TextBlock Label(string value, double size, Brush color)
        { return new TextBlock { Text = value ?? "", FontSize = size, Foreground = color, TextWrapping = TextWrapping.Wrap }; }
        public static Button Button(string text, Action action, bool primary = false)
        {
            var b = new Button { Content = text, Padding = new Thickness(14, 9, 14, 9), Margin = new Thickness(0, 0, 8, 8),
                Background = primary ? Accent : Panel, Foreground = primary ? Bg : Text, BorderBrush = Line, BorderThickness = new Thickness(1),
                Cursor = Cursors.Hand, FontSize = 14 };
            b.Click += delegate { action(); };
            return b;
        }
        public static void Place(Grid grid, UIElement child, int col, int row)
        { Grid.SetColumn(child, col); Grid.SetRow(child, row); grid.Children.Add(child); }
        public static StackPanel Stack() { return new StackPanel(); }
    }

    class Choice
    {
        public Source Source; public string Key; public string Name;
        public override string ToString() { return Name; }
    }

    class MainWindow : Window
    {
        Shelf shelf;
        readonly List<Title> originals = Data.Originals();
        readonly Dictionary<string, Catalog> catalogs = new Dictionary<string, Catalog>();
        readonly StackPanel content = Theme.Stack();
        readonly TextBox search = new TextBox();
        readonly Dictionary<string, Button> nav = new Dictionary<string, Button>();
        string page = "Home", filter = "All";
        bool storageAvailable = true;
        public MainWindow()
        {
            Title = "FrameShelf Desktop"; Width = 1120; Height = 760; MinWidth = 680; MinHeight = 480;
            Background = Theme.Bg; Foreground = Theme.Text; FontFamily = new FontFamily("Segoe UI");
            try { shelf = Data.Read(); }
            catch (Exception e) { shelf = new Shelf(); storageAvailable = false; MessageBox.Show(this, "The existing library could not be read. It will be left untouched.\n" + e.Message, "FrameShelf"); }
            var root = new Grid();
            root.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(190) });
            root.ColumnDefinitions.Add(new ColumnDefinition());
            var side = new StackPanel { Background = Theme.Side, Margin = new Thickness(0) };
            var brand = new StackPanel { Margin = new Thickness(18, 26, 10, 30) };
            var mark = new Canvas { Width = 44, Height = 38, HorizontalAlignment = HorizontalAlignment.Left };
            for (int i = 0; i < 3; i++)
            {
                var box = new Border { Width = 31, Height = 24, CornerRadius = new CornerRadius(4), BorderThickness = new Thickness(2),
                    BorderBrush = i == 2 ? Theme.Accent : Theme.Brush("#66A9FF"), Background = Theme.Side };
                Canvas.SetLeft(box, i * 5); Canvas.SetTop(box, i * 5); mark.Children.Add(box);
            }
            var triangle = new System.Windows.Shapes.Polygon { Points = new PointCollection { new Point(19, 14), new Point(30, 21), new Point(19, 28) }, Fill = Theme.Accent };
            mark.Children.Add(triangle); brand.Children.Add(mark);
            brand.Children.Add(Theme.Label("FrameShelf", 23, Theme.Text)); side.Children.Add(brand);
            foreach (string name in new[] { "Home", "Discover", "Library", "Settings" })
            {
                string destination = name;
                var button = Theme.Button(name, delegate { page = destination; search.Text = ""; filter = "All"; Render(); });
                button.HorizontalContentAlignment = HorizontalAlignment.Left; button.Margin = new Thickness(12, 0, 12, 8);
                nav[name] = button; side.Children.Add(button);
            }
            Theme.Place(root, side, 0, 0);
            var main = new DockPanel { LastChildFill = true };
            var top = new DockPanel { Margin = new Thickness(24, 20, 24, 12) };
            var add = Theme.Button("+ Add video", AddVideo, true); DockPanel.SetDock(add, Dock.Right); top.Children.Add(add);
            search.Background = Theme.Panel; search.Foreground = Theme.Text; search.BorderBrush = Theme.Line;
            search.Padding = new Thickness(10, 8, 10, 8); search.Margin = new Thickness(0, 0, 12, 8);
            search.ToolTip = "Search titles"; search.TextChanged += delegate { Render(); };
            top.Children.Add(search); DockPanel.SetDock(top, Dock.Top); main.Children.Add(top);
            var scroll = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = content, Margin = new Thickness(24, 8, 16, 20) };
            main.Children.Add(scroll); Theme.Place(root, main, 1, 0); Content = root;
            Loaded += async delegate { Render(); await LoadProviders(); };
            Render();
        }
        void Save()
        {
            if (!storageAvailable) { MessageBox.Show(this, "Library storage is unavailable. Export your changes before closing.", "FrameShelf"); return; }
            try { Data.Save(shelf); }
            catch (Exception e) { MessageBox.Show(this, "Could not save library: " + e.Message, "FrameShelf"); }
        }
        List<Title> CatalogItems()
        { return originals.Concat(catalogs.Values.SelectMany(c => c.items)).GroupBy(t => t.id).Select(g => g.First()).ToList(); }
        Title Existing(string id) { return shelf.items.FirstOrDefault(t => t.id == id); }
        Title Retain(Title item) { var found = Existing(item.id); if (found != null) return found; shelf.items.Add(item); return item; }
        void Heading(string text, double size, Brush color)
        { var label = Theme.Label(text, size, color); label.Margin = new Thickness(0, 8, 0, 12); content.Children.Add(label); }
        void Cards(string heading, IEnumerable<Title> titles)
        {
            var list = titles.ToList(); Heading(heading, 23, Theme.Text);
            if (list.Count == 0) { Heading("No titles here yet.", 14, Theme.Muted); return; }
            var wrap = new WrapPanel(); content.Children.Add(wrap);
            foreach (Title item in list)
            {
                Title captured = item;
                var card = new Button { Width = 195, Height = 140, Margin = new Thickness(0, 0, 12, 12), Padding = new Thickness(0),
                    Background = Theme.Panel, BorderBrush = Theme.Line, BorderThickness = new Thickness(1), Cursor = Cursors.Hand, HorizontalContentAlignment = HorizontalAlignment.Stretch };
                var panel = new DockPanel();
                int n = Math.Abs((item.title.GetHashCode() % 4));
                string[] colors = { "#1B4460", "#513653", "#224B43", "#4D3A26" };
                var art = new Border { Height = 76, Background = Theme.Brush(colors[n]) };
                art.Child = new TextBlock { Text = item.title.Length > 1 ? item.title.Substring(0, 2).ToUpperInvariant() : item.title,
                    Foreground = Theme.Accent, FontSize = 26, FontWeight = FontWeights.Bold, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
                DockPanel.SetDock(art, Dock.Top); panel.Children.Add(art);
                var text = new StackPanel { Margin = new Thickness(8, 5, 5, 3) };
                text.Children.Add(new TextBlock { Text = item.title, Foreground = Theme.Text, FontWeight = FontWeights.SemiBold, TextTrimming = TextTrimming.CharacterEllipsis });
                text.Children.Add(Theme.Label((item.year ?? "Personal") + " · " + (item.type == "series" ? "Series" : "Film"), 12, Theme.Muted));
                panel.Children.Add(text); card.Content = panel; card.Click += delegate { Details(captured); }; wrap.Children.Add(card);
            }
        }
        void Render()
        {
            if (content == null || search == null || shelf == null) return;
            content.Children.Clear();
            foreach (var pair in nav) pair.Value.Background = pair.Key == page ? Theme.Brush("#23382F") : Theme.Panel;
            string q = (search.Text ?? "").Trim();
            if (q.Length > 0)
            {
                var all = CatalogItems().Concat(shelf.items).GroupBy(t => t.id).Select(g => g.Last());
                Cards("Search results", all.Where(t => ((t.title ?? "") + " " + (t.description ?? "")).IndexOf(q, StringComparison.OrdinalIgnoreCase) >= 0)); return;
            }
            if (page == "Home")
            {
                Heading("FrameShelf", 34, Theme.Accent);
                Heading("Your independent video library", 16, Theme.Muted);
                Cards("Continue watching", shelf.items.Where(t => t.progress != null && t.progress.Values.Any(p => p != null && p.time > 0 && p.time < p.duration - 2)));
                Cards("Your shelf", shelf.items.Where(t => t.saved));
                Cards("Explore", CatalogItems()); return;
            }
            if (page == "Library") { Cards("Library", shelf.items.Where(t => t.saved)); return; }
            if (page == "Discover")
            {
                Heading("Discover", 32, Theme.Text);
                var buttons = new WrapPanel(); content.Children.Add(buttons);
                foreach (string f in new[] { "All", "Films", "Series" })
                {
                    string selected = f; buttons.Children.Add(Theme.Button(f, delegate { filter = selected; Render(); }, filter == f));
                }
                Func<Title, bool> match = t => filter == "All" || (filter == "Films" ? t.type == "movie" : t.type == "series");
                Cards("FrameShelf originals", originals.Take(3).Where(match));
                Cards("Open movies", originals.Skip(3).Where(match));
                foreach (var catalog in catalogs.Values) Cards(catalog.name, catalog.items.Where(match));
                return;
            }
            Heading("Settings", 32, Theme.Text);
            Heading("Your library is stored on this computer.", 15, Theme.Muted);
            var actions = new WrapPanel(); content.Children.Add(actions);
            actions.Children.Add(Theme.Button("Export library", Export));
            actions.Children.Add(Theme.Button("Import library", Import));
            Heading("Discovery providers", 22, Theme.Text);
            Heading("Connect only trusted HTTPS FrameShelf catalogs.", 14, Theme.Muted);
            content.Children.Add(Theme.Button("Add provider", AddProvider));
            foreach (string url in shelf.providers) Heading(url, 13, Theme.Muted);
        }

        Window Dialog(string title, double width, double height, out StackPanel body)
        {
            var window = new Window { Title = title, Width = width, Height = height, Owner = this, WindowStartupLocation = WindowStartupLocation.CenterOwner,
                Background = Theme.Bg, Foreground = Theme.Text, ResizeMode = ResizeMode.CanResize, FontFamily = FontFamily };
            body = new StackPanel { Margin = new Thickness(22) };
            window.Content = new ScrollViewer { Content = body, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
            return window;
        }
        TextBox Field(StackPanel panel, string label, string initial = "")
        {
            panel.Children.Add(Theme.Label(label, 14, Theme.Muted));
            var box = new TextBox { Text = initial, Padding = new Thickness(8), Margin = new Thickness(0, 4, 0, 12),
                Background = Theme.Panel, Foreground = Theme.Text, BorderBrush = Theme.Line };
            panel.Children.Add(box); return box;
        }
        void AddVideo()
        {
            StackPanel body; var dialog = Dialog("Add video", 480, 390, out body);
            body.Children.Add(Theme.Label("Add a film", 25, Theme.Text));
            var title = Field(body, "Title");
            var source = Field(body, "HTTPS video URL or local file");
            body.Children.Add(Theme.Button("Browse files", delegate {
                var picker = new OpenFileDialog { Filter = "Video files|*.mp4;*.m4v;*.wmv;*.avi;*.mov|All files|*.*" };
                if (picker.ShowDialog(dialog) == true) source.Text = picker.FileName;
            }));
            var description = Field(body, "Description (optional)");
            body.Children.Add(Theme.Button("Save to library", delegate {
                if (String.IsNullOrWhiteSpace(title.Text) || !Data.SourceValid(source.Text.Trim(), true))
                { MessageBox.Show(dialog, "Enter a title and choose a local file or HTTPS video URL.", "FrameShelf"); return; }
                shelf.items.Add(new Title { id = Guid.NewGuid().ToString(), title = title.Text.Trim(), type = "movie", saved = true,
                    description = description.Text.Trim(), sources = new List<Source> { new Source { url = source.Text.Trim(), label = "Video" } } });
                Save(); dialog.Close(); page = "Library"; search.Text = ""; Render();
            }, true));
            dialog.ShowDialog();
        }
        void Details(Title selected)
        {
            Title item = Existing(selected.id) ?? selected;
            StackPanel body; var dialog = Dialog(item.title, 520, 410, out body);
            body.Children.Add(Theme.Label(item.title, 28, Theme.Text));
            body.Children.Add(Theme.Label((item.year ?? "Personal") + " · " + (item.type == "series" ? "Series" : "Film"), 14, Theme.Muted));
            var description = Theme.Label(item.description, 16, Theme.Text); description.Margin = new Thickness(0, 12, 0, 16); body.Children.Add(description);
            var choices = new List<Choice>();
            if (item.type == "series")
                foreach (var ep in item.episodes)
                    foreach (var src in ep.sources) choices.Add(new Choice { Source = src, Key = ep.id, Name = ep.title + " · " + (src.label ?? "Video") });
            else
                foreach (var src in item.sources) choices.Add(new Choice { Source = src, Key = "movie", Name = src.label ?? "Video" });
            var select = new ComboBox { ItemsSource = choices, SelectedIndex = 0, Margin = new Thickness(0, 0, 0, 14), Padding = new Thickness(7) };
            body.Children.Add(select);
            var actions = new WrapPanel(); body.Children.Add(actions);
            actions.Children.Add(Theme.Button("Play", delegate {
                var choice = select.SelectedItem as Choice; if (choice == null) return;
                item = Retain(item); Save(); dialog.Close(); Play(item, choice);
            }, true));
            actions.Children.Add(Theme.Button(item.saved ? "Remove from shelf" : "Save to shelf", delegate {
                item = Retain(item); item.saved = !item.saved; Save(); dialog.Close(); Render();
            }));
            dialog.ShowDialog();
        }
        void Play(Title item, Choice choice)
        {
            string path;
            try { path = Data.MediaPath(choice.Source.url); }
            catch (Exception e) { MessageBox.Show(this, e.Message, "Playback"); return; }
            var window = new Window { Title = item.title + " · FrameShelf", Width = 920, Height = 610, Owner = this,
                WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = Brushes.Black, Foreground = Theme.Text };
            var layout = new DockPanel(); window.Content = layout;
            var controls = new StackPanel { Orientation = Orientation.Horizontal, Background = Theme.Side, Margin = new Thickness(0) };
            DockPanel.SetDock(controls, Dock.Bottom); layout.Children.Add(controls);
            var media = new MediaElement { LoadedBehavior = MediaState.Manual, UnloadedBehavior = MediaState.Stop, Stretch = Stretch.Uniform };
            layout.Children.Add(media);
            bool playing = false, seeking = false, opened = false;
            var toggle = new Button { Content = "Pause", Padding = new Thickness(14, 7, 14, 7), Margin = new Thickness(8) };
            controls.Children.Add(toggle);
            var seek = new Slider { Minimum = 0, Maximum = 1, Width = 310, VerticalAlignment = VerticalAlignment.Center, Margin = new Thickness(8) };
            controls.Children.Add(seek);
            var clock = Theme.Label("00:00", 14, Theme.Text); clock.VerticalAlignment = VerticalAlignment.Center; controls.Children.Add(clock);
            var status = Theme.Label("", 14, Theme.Muted); status.VerticalAlignment = VerticalAlignment.Center; status.Margin = new Thickness(10); controls.Children.Add(status);
            Action save = delegate {
                if (!opened || !media.NaturalDuration.HasTimeSpan) return;
                double duration = media.NaturalDuration.TimeSpan.TotalSeconds;
                if (duration <= 0) return;
                item.progress[choice.Key] = new Progress { time = media.Position.TotalSeconds, duration = duration }; Save();
            };
            toggle.Click += delegate {
                if (!opened) return;
                if (playing) { media.Pause(); playing = false; toggle.Content = "Play"; save(); }
                else { media.Play(); playing = true; toggle.Content = "Pause"; }
            };
            seek.PreviewMouseDown += delegate { seeking = true; };
            seek.PreviewMouseUp += delegate {
                if (opened) media.Position = TimeSpan.FromSeconds(seek.Value);
                seeking = false; save();
            };
            seek.KeyUp += delegate { if (opened) { media.Position = TimeSpan.FromSeconds(seek.Value); save(); } };
            media.MediaOpened += delegate {
                opened = true; status.Text = "";
                if (media.NaturalDuration.HasTimeSpan)
                {
                    double duration = media.NaturalDuration.TimeSpan.TotalSeconds; seek.Maximum = Math.Max(1, duration);
                    Progress p;
                    if (item.progress.TryGetValue(choice.Key, out p) && p != null && p.time > 0 && p.time < duration - 2)
                        media.Position = TimeSpan.FromSeconds(p.time);
                }
            };
            media.MediaFailed += delegate(object sender, ExceptionRoutedEventArgs e) {
                playing = false; status.Text = "Playback failed. Check the source and Windows codecs.";
            };
            media.MediaEnded += delegate { playing = false; toggle.Content = "Play"; save(); };
            var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
            int ticks = 0;
            timer.Tick += delegate {
                if (!opened) return;
                if (!seeking) seek.Value = Math.Min(seek.Maximum, media.Position.TotalSeconds);
                clock.Text = TimeSpan.FromSeconds(Math.Max(0, media.Position.TotalSeconds)).ToString(@"mm\:ss");
                if (++ticks % 5 == 0 && playing) save();
            };
            window.Loaded += delegate {
                try
                {
                    media.Source = new Uri(path, UriKind.Absolute); media.Play(); playing = true; timer.Start();
                }
                catch (Exception e) { status.Text = "Cannot open video: " + e.Message; }
            };
            window.Closed += delegate { timer.Stop(); save(); media.Stop(); Render(); };
            window.ShowDialog();
        }
        void Export()
        {
            var file = new SaveFileDialog { Filter = "FrameShelf backup|*.json", FileName = "frameshelf-backup.json" };
            if (file.ShowDialog(this) != true) return;
            try { File.WriteAllText(file.FileName, Data.Json().Serialize(shelf), Encoding.UTF8); }
            catch (Exception e) { MessageBox.Show(this, e.Message, "Export failed"); }
        }
        void Import()
        {
            var file = new OpenFileDialog { Filter = "FrameShelf backup|*.json" };
            if (file.ShowDialog(this) != true) return;
            try
            {
                var imported = Data.Json().Deserialize<Shelf>(File.ReadAllText(file.FileName));
                if (imported == null || imported.version != 1 || imported.items == null || imported.items.Count > 1000)
                    throw new InvalidDataException("Invalid FrameShelf backup.");
                int skipped = 0;
                foreach (var item in imported.items)
                {
                    if (item == null || !item.demo || item.sources == null) continue;
                    foreach (var src in item.sources)
                        if (src != null && src.url != null && src.url.StartsWith("./media/") && Data.Media.Contains(src.url.Substring(8)))
                            src.url = "bundle:" + src.url.Substring(8);
                }
                imported.items = imported.items.Where(t => { bool ok = Data.Valid(t, true); if (!ok) skipped++; return ok; })
                    .GroupBy(t => t.id).Select(g => g.First()).ToList();
                imported.providers = (imported.providers ?? new List<string>()).Where(Data.Https).Distinct().Take(20).ToList();
                if (MessageBox.Show(this, "Replace this computer's library with the backup? " + skipped + " unsupported titles will be skipped. Browser-stored local files cannot be imported.",
                    "Import library", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
                if (!storageAvailable) { MessageBox.Show(this, "Existing library could not be read. Import was not applied.", "FrameShelf"); return; }
                shelf = imported; Save(); catalogs.Clear(); Render(); awaitProviders();
            }
            catch (Exception e) { MessageBox.Show(this, "Import failed: " + e.Message, "FrameShelf"); }
        }
        async void awaitProviders() { await LoadProviders(); }
        async System.Threading.Tasks.Task<Catalog> FetchCatalog(string url)
        {
            if (!Data.Https(url)) throw new InvalidDataException("Use an HTTPS catalog URL.");
            ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
            using (var handler = new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false })
            using (var client = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(12), MaxResponseContentBufferSize = 1000000 })
            {
                string json = await client.GetStringAsync(url);
                var catalog = Data.Json().Deserialize<Catalog>(json);
                if (catalog == null || catalog.version != 1 || String.IsNullOrWhiteSpace(catalog.name) || catalog.items == null || catalog.items.Count > 250)
                    throw new InvalidDataException("Invalid catalog.");
                var ids = new HashSet<string>();
                foreach (var item in catalog.items)
                {
                    if (!Data.Valid(item, false) || !ids.Add(item.id) ||
                        item.sources.Concat(item.episodes.SelectMany(e => e.sources)).Any(s => !Data.Https(s.url)))
                        throw new InvalidDataException("Invalid catalog title or source.");
                    item.id = Data.ProviderId(url, item.id); item.demo = false; item.saved = false;
                    item.progress = new Dictionary<string, Progress>();
                }
                return catalog;
            }
        }
        async System.Threading.Tasks.Task LoadProviders()
        {
            foreach (string url in shelf.providers.ToArray())
            {
                try { catalogs[url] = await FetchCatalog(url); }
                catch { catalogs.Remove(url); }
            }
            Render();
        }
        void AddProvider()
        {
            StackPanel body; var dialog = Dialog("Connect provider", 490, 250, out body);
            body.Children.Add(Theme.Label("Connect a trusted HTTPS catalog. The provider receives requests when FrameShelf opens.", 15, Theme.Muted));
            var url = Field(body, "Catalog URL");
            var connect = Theme.Button("Connect", delegate { }, true);
            connect.Click += async delegate {
                string value = url.Text.Trim();
                if (!Data.Https(value) || shelf.providers.Contains(value) || shelf.providers.Count >= 20)
                { MessageBox.Show(dialog, "Enter a new HTTPS catalog URL.", "FrameShelf"); return; }
                connect.IsEnabled = false;
                try
                {
                    Catalog catalog = await FetchCatalog(value);
                    shelf.providers.Add(value); catalogs[value] = catalog; Save(); dialog.Close(); page = "Discover"; search.Text = ""; Render();
                }
                catch (Exception e) { MessageBox.Show(dialog, "Could not connect: " + e.Message, "FrameShelf"); }
                finally { connect.IsEnabled = true; }
            };
            body.Children.Add(connect); dialog.ShowDialog();
        }
    }

    static class Program
    {
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        static extern IntPtr FindWindow(string className, string windowName);
        [DllImport("user32.dll")]
        static extern bool ShowWindow(IntPtr window, int command);
        [DllImport("user32.dll")]
        static extern bool SetForegroundWindow(IntPtr window);
        static void SelfTest(string output)
        {
            var originals = Data.Originals();
            if (originals.Count != 4 || !originals.All(t => Data.Valid(t, false))) throw new Exception("Invalid originals");
            if (Data.Https("javascript:alert(1)") || Data.Https("https://user:pass@example.com/")) throw new Exception("Unsafe URL");
            foreach (string name in Data.Media)
                using (Stream stream = typeof(Data).Assembly.GetManifestResourceStream("FrameShelf.Media." + name))
                    if (stream == null || stream.Length == 0) throw new Exception("Missing media: " + name);
            var shelf = new Shelf(); shelf.items.Add(originals[0]);
            var roundTrip = Data.Json().Deserialize<Shelf>(Data.Json().Serialize(shelf));
            if (roundTrip.items.Count != 1 || !Data.Valid(roundTrip.items[0], false)) throw new Exception("Library round trip failed");
            File.WriteAllText(output, "Native self-test passed.");
        }
        [STAThread]
        public static int Main(string[] args)
        {
            if (args.Length == 2 && args[0] == "--self-test")
            {
                try { SelfTest(args[1]); return 0; }
                catch (Exception e) { File.WriteAllText(args[1], e.ToString()); return 1; }
            }
            bool created;
            using (var mutex = new Mutex(true, @"Local\FrameShelf.Native.Desktop", out created))
            {
                if (!created)
                {
                    IntPtr existing = FindWindow(null, "FrameShelf Desktop");
                    if (existing != IntPtr.Zero) { ShowWindow(existing, 9); SetForegroundWindow(existing); }
                    return 0;
                }
                var app = new Application();
                return app.Run(new MainWindow());
            }
        }
    }
}
