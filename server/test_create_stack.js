const http = require('http');

const payload = JSON.stringify({
    name: "Automated Test Stack",
    modules: [
        {
            title: "Module 1: Intro",
            tasks: [
                { description: "Task 1.1" },
                { description: "Task 1.2" }
            ],
            resources: [
                { title: "Intro PDF", url: "http://example.com/doc.pdf", type: "pdf" }
            ]
        },
        {
            title: "Module 2: Advanced",
            tasks: [],
            resources: [
                { title: "Demo Video", url: "http://example.com/vid.mp4", type: "video" }
            ]
        }
    ]
});

const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/admin/create-stack',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': payload.length
    }
};

const req = http.request(options, res => {
    console.log(`StatusCode: ${res.statusCode}`);

    let data = '';
    res.on('data', chunk => {
        data += chunk;
    });

    res.on('end', () => {
        console.log('Response:', data);
    });
});

req.on('error', error => {
    console.error(error);
});

req.write(payload);
req.end();
